# New member: from Discord to SAM

The steps until a new person can use SAM: who does what, where, and what happens next.

**Status: planned.** This is the process with the single sign-on, which is not live yet (issue [#2360](https://github.com/simonknittel/sam/issues/2360)). The steps of Human Resources are the same today. These points are different until then:

- SAM shows the pages of the steps 5 to 7 itself, with other titles. The page with the Discord ID has the title "Anmeldung erfolgreich".
- The person accepts the privacy policy with the link in the email, together with the email address.
- In step 11, the person loads the page again.
- The tables "When a step does not work" and "Later changes" describe the new behavior.

## Who takes part

| Who | Task |
| - | - |
| New person | Makes the Discord account, signs in, accepts the privacy policy and confirms the email address. |
| Human Resources (HR) | Makes the citizen, connects it with the Discord account, and assigns the first roles. |
| SAM | Checks each login, sends the email, and connects the login with the citizen. |

HR is each person with these permissions. The settings of the app IAM name the roles of HR, and the page "Freigabe erforderlich" shows the persons with these roles.

| Permission | For the step |
| - | - |
| `citizen;create` | Make the citizen |
| `handle;create`, `handle;confirm` | Enter and confirm the handle |
| `discord-id;read`, `discord-id;create`, `discord-id;confirm` | Enter and confirm the Discord ID |
| `otherRole;assign` for each role | Assign the roles |

## Overview

```mermaid
sequenceDiagram
  actor Person as New person
  participant Discord
  participant SAM
  participant Login as Authentication service
  actor HR as Human Resources

  Person->>Discord: 1. Make an account, confirm the email address
  Person->>Discord: 2. Join the Discord server
  Person->>SAM: 3. Click "Login"
  SAM->>Login: Forward the browser
  Login->>Discord: Forward the browser
  Discord->>Person: Ask for the permission
  Person->>Discord: 4. Click "Autorisieren"
  Discord->>Login: Send the profile, the email address and the membership
  Login->>Login: Check the membership and the email address
  Login->>Person: Show the page "Account anlegen", because there is no account yet
  Person->>Login: 5. Read the privacy policy and click "Akzeptieren"
  Login->>Person: Send an email with a link
  Person->>Login: 6. Open the link and click "Zu SAM"
  Login->>Person: Show the page "Freigabe erforderlich" with the Discord ID
  Person->>HR: 7. Send the Discord ID and the handle
  HR->>SAM: 8. Make the citizen
  HR->>SAM: 9. Enter and confirm the handle and the Discord ID
  SAM->>SAM: Connect the login with the citizen
  HR->>SAM: 10. Assign the roles
  Person->>Login: 11. Click "Status prüfen"
  Login->>Person: Show the page "Alles erledigt"
  Person->>SAM: Click "Zu SAM"
  SAM->>Person: Show the welcome
  Person->>SAM: 12. Follow "Erste Schritte"
```

## The steps

| # | Who | Where | Action | Result |
| - | - | - | - | - |
| 1 | New person | Discord | Make a Discord account and confirm its email address. An account with only a phone number is not sufficient. Also turn on two-factor authentication: some roles and external apps require it. | A Discord account that SAM accepts |
| 2 | New person | Discord | Join the Discord server of the organization. Everybody can join it. | The person can sign in, but has no access to SAM yet. |
| 3 | New person | Start page of SAM | Click "Login". | Discord opens. |
| 4 | New person | Page of Discord | Sign in to Discord if necessary, and click "Autorisieren". SAM gets the profile, the email address and the membership in the Discord server, but not the password. Discord asks at each login. The person can also change to a different Discord account there. | The page "Account anlegen" |
| 5 | New person | Page "Account anlegen" | Read the privacy policy and click "Akzeptieren". | SAM makes the user and sends the email. |
| 6 | New person | Own mailbox | Open the link in the email. It is valid for 24 hours. Then click "Zu SAM". | The address is confirmed, and the page "Freigabe erforderlich" opens. |
| 7 | New person | Page "Freigabe erforderlich" | Send the Discord ID on this page and the own Star Citizen handle to HR. The link "Human Resources" shows the contacts. | HR can start. |
| 8 | HR | SAM: menu "Neu" → "Citizen" | Make the citizen with the Spectrum ID. If the citizen exists already, SAM opens it. | A citizen without a handle and without roles |
| 9 | HR | SAM: profile of the citizen → "Übersicht" | Open the history of "Handle", enter the value, and click "Bestätigen". Do the same for "Discord ID". | SAM connects the login with the citizen at once. |
| 10 | HR | SAM: profile of the citizen → "Rollen" → "Bearbeiten" | Assign the roles. At least one role must have the permission "Anmelden" (`login;manage`). | The person has the clearance. |
| 11 | New person | Page "Freigabe erforderlich" | Click "Status prüfen", and then "Zu SAM". A new login with Discord is not necessary. | SAM opens. |
| 12 | New person | SAM: dashboard | Follow "Erste Schritte": events, fleet, notifications, profile. | The person can use SAM. |

**Only HR gives the access.** Everybody can do the steps 1 to 6. Without a citizen that has the confirmed Discord ID and a role with "Anmelden", the person sees only the page "Freigabe erforderlich".

**The sequence can change.** HR can do the steps 8 to 10 before the first login, when it knows the Discord ID. Then the person can enter SAM directly after step 6.

**The Discord ID is the connection.** Without a confirmed Discord ID, the login has no citizen and thus no roles. Only one citizen can have a Discord ID, and nobody can confirm their own one.

## When a step does not work

| Problem | Reason | Who helps |
| - | - | - |
| The login was cancelled | The person clicked "Abbrechen" on the page of Discord. | New person: start the login again |
| "Kein Mitglied unseres Discord-Servers" | The person did not join the server, or the browser uses a different Discord account. | New person |
| The email address in Discord is not confirmed or missing | Discord did not verify an address. | New person, in the settings of Discord |
| The email address belongs to a different SAM account | The person already has a user with a different Discord account. | Admin |
| No email | It is in the spam folder, or the address in Discord is wrong. The page can send it again after one minute. A person with `user;manage` can confirm the address in the app IAM → "Benutzer". | New person, then an admin |
| "Link ungültig" | The link is older than 24 hours, already used, or for an older address. | New person: sign in again and request a new email |
| "Freigabe erforderlich" does not go away | The Discord ID is not confirmed, no role has "Anmelden", the person did not reach the highest level of the role, or a role has "Gesperrt" (`login;negate`). | HR |
| Two-factor authentication is necessary | A role or the external app requires it. | New person: turn it on in Discord, then sign in again |

## Later changes

| Change | What happens | Who does what |
| - | - | - |
| 31 days after the last login with Discord | SAM asks for a new login. | The person signs in again. |
| New email address in Discord | At the next login, SAM sends a new email and blocks the access until the confirmation. | The person opens the link. |
| New Discord account | The new account has no citizen. | The person signs in with it (steps 3 to 6). HR enters and confirms the new Discord ID (step 9). The roles stay. When the new account has the same email address as the old one, an admin must help first. |
| More rights | They apply at once. | HR or the leaders assign more roles (step 10). |
| The person leaves | Without a role with "Anmelden", the access to SAM and to the external apps ends. An open session in an external app stays until the app ends it. | HR removes the roles. An admin can also ban the user. |

## See also

- [Permissions](../architecture/permissions.md): how the roles give permissions.
