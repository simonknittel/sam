# Embedded App Authentication

This document is the contract for the teams of the external apps.

SAM can embed an external app in an iframe under `/app/external/<app>`. SAM
appends a short-lived, signed JSON Web Token to the iframe URL. The token tells
who the current user is and which permissions they have. The app verifies the
token with only the public key of SAM. Without the token, the app cannot
identify the user, and each person who knows the URL can read its content.

> [!IMPORTANT]
> This is an interim solution. An OAuth 2.0 flow will replace it (see the
> [OAuth design](./mcp-server.md#oauth-design) of SAM). The claims have the
> usual names, so that most of your verification code can stay.

## Overview

|                  |                                                                                  |
| ---------------- | -------------------------------------------------------------------------------- |
| Transport        | Query parameter `jwt` on the iframe URL (default, see [Exceptions](#exceptions)) |
| Algorithm        | `ES256` (ECDSA on P-256), and no other                                           |
| Key set          | `https://<sam-host>/.well-known/jwks.json` (public, CORS-enabled)                |
| Issuer (`iss`)   | `https://<sam-host>`                                                             |
| Audience (`aud`) | A string agreed with us for each app                                             |
| Lifetime         | 5 minutes (default, see [Exceptions](#exceptions))                               |

Each environment of SAM signs with its own key.

## Enable the tokens for your app

Embed authentication is off until we turn it on for your app. We turn it on only
for apps that we control: a token in a query string goes into access logs, the
browser history and `Referer` headers, thus the recipient must obey the rules
below. We need:

1. the audience string you want in `aud` (usually the origin of your app), and
2. the list of permission resources that your app uses (see
   [`permissions`](#permissions)).

In SAM, these settings are in the tile "Anmeldung" of the app on
`/app/apps/external`. The MCP tool `update_external_app` changes them too.

## The token

Header:

```json
{
  "alg": "ES256",
  "kid": "Byl8qY6Wxan2E05c1CiRPNdhPCrw2ElkZDIsS49zMUE"
}
```

Payload:

```json
{
  "iss": "https://sam.example.com",
  "aud": "https://your-app.example.com",
  "sub": "clog1zezo04isul0nfes57hmo",
  "preferred_username": "SomeHandle",
  "permissions": ["event;read", "event;manage;flowId=abc"],
  "jti": "dwr5fqnkxk1fflu7pc00py89",
  "iat": 1787165428,
  "exp": 1787165728
}
```

### `sub`

The SAM entity id of the user. **This is the only stable identifier in the
token.** Use it, and only it, as the key for your own user records.

### `preferred_username`

The Star Citizen handle of the user. Use it as display text only.

> [!WARNING]
> The handle is not a key: it changes when a person changes their name in
> RSI. Read it again from each token that you receive.

For a user without a confirmed handle, the claim is absent, never `null`.

### `permissions`

SAM permission strings with the form `resource;operation` or
`resource;operation;key=value;…`, for example:

- `event;read`
- `event;manage;flowId=abc`
- `note;manage;noteTypeId=1;classificationLevelId=2`

The array includes only the resources that your app declared, sorted and
without duplicates. For a user who has none of these permissions, the array is
empty. The claim is never absent.

- **Attribute values are ids, and they are not escaped.** Split on `;` for
  the segments, and split on the first `=` in a segment.
- **The token does not show the admin mode of SAM.** The token of an admin
  includes only the permissions of the own roles, because admin mode is a
  concept of SAM, not of your app.

### `jti`

A unique id for each token, for your
[protection against replay](#replay-protection).

## Verify the token

All verification occurs on your side. The reference implementation with
[`jose`](https://github.com/panva/jose):

```ts
import { createRemoteJWKSet, jwtVerify } from "jose";

// Module scope: the key set caches and refreshes itself
const jsonWebKeySet = createRemoteJWKSet(
  new URL("https://sam.example.com/.well-known/jwks.json"),
);

export const verifySamToken = async (token: string) => {
  const { payload } = await jwtVerify(token, jsonWebKeySet, {
    // Never omit this. A verifier that accepts the token's own `alg`
    // value is not safe.
    algorithms: ["ES256"],
    issuer: "https://sam.example.com",
    audience: "https://your-app.example.com",
  });

  return {
    entityId: payload.sub!,
    handle: payload.preferred_username as string | undefined,
    permissions: payload.permissions as string[],
  };
};
```

Requirements, with the most important first:

1. **Pin the algorithm to `ES256`.** Without this, an attacker can make a
   verifier accept `none` or an HMAC that is signed with the public key.
2. **Pin `aud` to your own audience string.** Without this, the controller
   of a different embed target can replay the token of a user against your
   app.
3. **Pin `iss`.** This keeps a token of local development out of production.
4. **Let the library enforce the expiry.** Each JWT library does this by
   default; do not increase the clock tolerance.
5. **Get the JWKS from the URL and let it refresh.** Do not hardcode the
   key. The `kid` and the key change on rotation, and rotation occurs
   without coordination with you.

## The 5-minute lifetime

SAM makes the token when it renders the page of your iframe. Exchange the token
for your own session immediately:

1. Your page loads with `?jwt=…`.
2. Verify the token and create your own session (a cookie, for example).
3. **Remove the parameter from the URL** with `history.replaceState()` or
   with a redirect to the clean URL.

Step 3 is mandatory, because a query string goes into access logs, the browser
history and the `Referer` header of each outbound link.

The expiry limits only the first load, not the time that the iframe can stay
open. SAM does not refresh the token: a new token changes the iframe URL, which
reloads the frame and destroys the entries of a form.

## Exceptions

An embed configuration (`EmbedAuthentication` in
`apps/app/src/modules/embed-authentication/utils/types.ts`) can set its own
query parameter and its own lifetime. Use these settings only for an app
that cannot do the handshake.

The statistics page (`/app/statistics`) is the only exception. It shows a
Grafana dashboard in its frame:

|                  |                                                |
| ---------------- | ---------------------------------------------- |
| Transport        | Query parameter `auth_token`                   |
| Audience (`aud`) | `sam-statistics-grafana`                       |
| Lifetime         | 1 hour                                         |
| `permissions`    | Empty: the page checks `globalStatistics;read` |

The reasons:

- Grafana reads the token only from the parameter `auth_token`.
- Grafana makes no session from the token. Its frontend keeps the token in
  memory and sends it with each request. Grafana examines the token each
  time, thus the dashboard stops at the expiry of the token. A lifetime of
  1 hour keeps the dashboard usable for a normal session.

The cost of the longer lifetime: a token from a log or from the browser
history stays valid for a longer time.

A new frame URL loads the dashboard again and resets its time range and
its filters. Thus the frame keeps its token until the user opens the page
again or clicks the button of the expiry note. Each render of the page on
the server signs a token, also a render that a different action starts,
but the frame ignores that token. Shortly before the expiry, a note covers
the frame. Its button renders the page again on the server and gives the
new token to the frame.

## Replay protection

This protection is optional: record each `jti` that you accepted for the
lifetime of the token, and reject repeats.

Reject a repeated `jti` only when a requester exchanges it for a **new** session.
Let through a requester that already has a valid session: a reload inside the
iframe requests the same URL with the same token.

## Key rotation

The key set has exactly one key for each environment. A rotation is one deploy
with the new key: the key set then does not have the previous key, and a verifier
refuses the tokens of the previous key. Thus do not pin a key, and get the key
set again when you see an unknown `kid`. `createRemoteJWKSet` does this.

The Grafana of the statistics page does not get the JWKS again for an
unknown `kid`. It keeps the JWKS for `cache_ttl` (60 minutes) and refuses
the tokens of a new key until then. SAM publishes only the key that it signs
with, thus it cannot publish a new key 60 minutes before it uses it. Restart
the Grafana after a key rotation. After the restart, a statistics token of
the previous key stops before its expiry: a reload of the statistics page
signs a token with the new key.

## What SAM does not do

- No token refresh, and no mechanism that keeps the embed authenticated
  after the handshake. The frame of the statistics page takes a new token
  only when the user clicks its button (see [Exceptions](#exceptions)).
- No introspection endpoint and no revocation. A token is valid until it
  expires.
- No encryption (JWE). The claims are the identity and the permissions of
  the user, shown to an app that will operate on them.
- No token for a user without a linked SAM entity (an admin can be in this
  state). The iframe then renders without the parameter. We recommend that
  your app then shows its anonymous behavior. The statistics page shows a
  note instead of its frame.
- No token when the signing key of SAM is not configured in an
  environment. The JWKS then serves `{"keys":[]}`. This is a valid document
  with the meaning "this issuer currently publishes no keys".

## SAM-side setup

See [Set up the local machine](../development/setup-local-machine.md#embedded-app-authentication)
to generate a key and to configure it for each environment.
