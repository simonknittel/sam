# Authentication service

The authentication service (`apps/auth`) is the OAuth 2.1 authorization server
of SAM. The MCP clients (for example Claude Code and ChatGPT) and the desktop
companion sign in through it. The web app has its own login (`next-auth`). Both
logins use the same rules for Discord (`signInWithDiscord()`).

Only the authentication service has the private signing key of the access
tokens. The [API service](./code-structure.md#inside-the-api-service) verifies
the tokens with the public key set. For the code, see the
[README](../../pnpm-monorepo/apps/auth/README.md) of the host.

## A connection

```mermaid
sequenceDiagram
  participant Client
  participant Browser
  participant Authentication as Authentication service
  participant Discord
  participant API as API service

  Client->>Browser: opens /authorize
  Browser->>Authentication: authorization request with PKCE
  Authentication->>Discord: login
  Discord->>Authentication: Discord account
  Authentication->>Browser: consent
  Browser->>Authentication: Allow
  Authentication->>Client: code, through the redirect URI
  Client->>Authentication: code, then a refresh token each hour
  Authentication->>Client: access token and refresh token
  Client->>API: request with the access token
```

- **The authentication service remembers nobody.** Each connection of a client
  goes through Discord, thus a logout in SAM leaves no login here.
- **No new users.** A person without a SAM account must sign in to SAM first. The
  page also tells the reason when the confirmed email address, the clearance,
  the two-factor authentication or the permission is missing.
- **Consent:** each consent makes a new grant (a "connected client" in the app
  KI-Agenten). The user can give an MCP client a name, and turn off tools or a whole
  group. A group that is off stays off for the tools that it gets later. Both
  can change later in the app KI-Agenten.
- **Errors:** an error of an authorization request shows a page with a link to
  the client, not a redirect. Each client document on the internet is a valid
  client, thus an automatic redirect would make the service an open redirector.

## Clients

- **MCP clients:** only Client ID Metadata Documents (CIMD). The client id is
  the HTTPS URL of the document. The service gets the document from there and
  keeps it in memory. A person who is not signed in can start this request, thus
  it accepts only public addresses, follows no redirect and limits the size.
  There is no Dynamic Client Registration.
- **The desktop companion** is a fixed client: `sam-desktop-companion`, with the
  redirect URI `http://127.0.0.1/callback` and the random port of the program
  (RFC 8252 section 7.3). It gets the addresses of the authentication service
  and of the API service from SAM
  (`<SAM address>/api/remote-control-program/desktop-companion/configuration`),
  and trusts only the hosts in this document. The installed versions that do not
  read it sign in through the app, which has an OAuth login only for them
  (`apps/app/src/modules/oauth`).

All clients are public clients (`none`) with the authorization code grant, PKCE
(`S256`) and refresh tokens.

## Resources

The client id selects the resource (RFC 8707). A client gets the one scope of
its resource, also when it asks for other scopes or for none. A different
`resource` parameter gives `invalid_target`.

| Resource | Resource URL (the audience) | Scope | Permission | Kill switch |
| - | - | - | - | - |
| MCP server (all clients except the desktop companion) | `<API address>/mcp` | `mcp` | `mcp;use` | `DisableMcpServer` |
| Remote Control Program (only the desktop companion) | `<API address>/remote-control-program` | `remote_control_program` | `remoteControlProgram;use` and a citizen | `DisableRemoteControlProgram` |

The service checks the ban, the clearance and the permission at the consent and
at each token request. Without them, a refresh token stays unused: it works again
when the user gets the permission back. While a kill switch is on, the token
endpoint answers `503` to the clients of the resource, and the pages show a
notice.

## Tokens

- **Access tokens:** ES256 JSON Web Tokens with a lifetime of 1 hour. The private
  claim `grant_id` is the id of the grant. The API service loads the grant on
  each request, thus a revoked grant, a ban and a lost permission stop the token
  at once.
- **Refresh tokens:** each use replaces the token, and the new token is valid for
  31 days. The reuse of an old token revokes the grant. Exception for a client
  that did not get the answer of a refresh, for example after a lost network
  connection: within 60 seconds, the old token works once more, but only while
  nobody used its replacement. The replacement that the client did not get
  becomes invalid.
- **Storage:** the database keeps only SHA-256 hashes of the codes, the tokens and
  the session identifiers. `midnight-automations` deletes the expired records, and
  the grants without a token. A grant that did something stays, because the system
  log shows the client of each action.
- **Permissions:** the own roles of the user. An admin can enable admin mode for
  one MCP client in the app KI-Agenten. The desktop companion never has admin
  mode.

## Endpoints

| Path | Purpose |
| - | - |
| `/.well-known/oauth-authorization-server` | Authorization server metadata (RFC 8414) |
| `/.well-known/jwks.json` | The public keys of the access tokens |
| `/authorize`, `/authorize/<id>` | Authorization request, and its continuation after the login and the consent |
| `/interaction/<id>` | Start of the login, and the consent |
| `/login/discord/callback` | The answer of Discord |
| `/token` | Authorization code and refresh |
| `/revoke` | Token revocation (RFC 7009), only for refresh tokens |
| `/roboto-mono.woff2` | The font of the pages |
| `/health` | Health check, only for the private network |
