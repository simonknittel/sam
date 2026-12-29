# SCIM

SAM is a SCIM 2.0 client ([RFC 7643](https://www.rfc-editor.org/rfc/rfc7643.html), [RFC 7644](https://www.rfc-editor.org/rfc/rfc7644.html)): it tells an external app which people can open it, and which roles they have. This document has only what the standard leaves open. It is the contract for the teams of these apps.

**Status: planned.** SAM does not send the requests yet (issue [#1539](https://github.com/simonknittel/sam/issues/1539)).

## Onboarding

The team of the app gives us:

1. The base URL of its SCIM server, and a bearer token
2. The roles that the app needs

## Requests

- SAM uses only `GET`, `POST` and `PUT`, for `/Users` and `/Groups`. It uses no filter, no `PATCH`, no `DELETE` and no discovery endpoints.
- SAM reads the users and the groups of the app in pages, compares them with what the app must have, and sends the difference. It does this soon after a change in SAM, and also at a fixed interval. Thus SAM also corrects the state after an outage, after a restored backup or after a change by hand.
- SAM ignores the users and the groups without an `externalId`.
- SAM sends one request at a time, first the users and then the groups. It waits 10 seconds for an answer.

## Users

A person gets a user when they can open the app in SAM, also before their first login.

| Field | Content |
| - | - |
| `externalId` | The id of the person. The login gives the same value as the claim `sub`. It never changes. |
| `userName`, `emails` | The confirmed email address. It can change. |
| `displayName` | The handle. It can change. |
| `active` | `false` after the loss of the access, a ban or the deletion in SAM. The app must then end the sessions of the user. |

SAM sends no other personal data, for example no real names.

## Groups

A group is a role that is selected for the app in SAM. Its `externalId` never changes, but its name can. When a role is no longer selected, SAM sends an empty list of members.
