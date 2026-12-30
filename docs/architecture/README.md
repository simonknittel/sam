# Architecture

The architecture and the systems of SAM. For the guides for the work on the repository, see [Development](../development/README.md).

## Overview

- [Systems](./systems.md): the systems that SAM consists of, their responsibilities and their connections.
- [Code structure](./code-structure.md): the hosts and the packages of the monorepo, and the dependency rule.

## Access

- [Access](./access.md): the overview of the permission systems and how they work together.
- [Permissions](./permissions.md): the rules of the permission model that are not easy to see in the code.
- [Item access](./item-access.md): the owner, the managers and the grants of single items, for example events, wiki pages and tasks.
- [Embedded App Authentication](./embedded-app-authentication.md): the signed token for the external apps under `/app/external/<app>`, as the contract for the teams of these apps.
- [SCIM](./scim.md): how SAM will send its people and roles to an external app, as the contract for the teams of these apps (planned).

## Features

- [Game MFD](./game-mfd.md): the dashboards with the live data of the game and the actions.
- [Authentication service](./authentication-service.md): the OAuth server for the AI agents and the desktop companion: the clients, the resources, the tokens and the kill switches.
- [MCP Server](./mcp-server.md): the connection of a client, the skills and the files for AI agents.
- [Notifications and reminders](./notifications.md): the definitions, the recipients and the delivery.
- [Remote Control Program](./remote-control-program/README.md): the connection between the game client and SAM, with the runtimes, the relay, the access layers and the consumers.
- [Search](./search.md): the search index, its permissions and the two kinds of hits.
- [Settings](./settings.md): the registry of the settings and their scopes.
