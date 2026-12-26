# Architecture

The architecture and the systems of SAM. The guides for the work on the repository are in [docs/development](../development/README.md).

## Overview

- [Systems](./systems.md): the systems that SAM consists of, their responsibilities and their connections.
- [Code structure](./code-structure.md): the hosts and the packages of the monorepo, the dependency rule, and the location of new code.

## Access

- [Access](./access.md): the overview of the permission systems and how they work together.
- [Permissions](./permissions.md): the rules of the permission model that are not easy to see in the code.
- [Item access](./item-access.md): the owner, the managers and the grants of single items, for example events, wiki pages and tasks.
- [Embedded App Authentication](./embedded-app-authentication.md): the signed token for the external apps under `/app/external/<app>`, as the contract for the teams of these apps.

## Features

- [Game MFD](./game-mfd.md): the dashboards with the live data of the game, and how to add a value, a control or a widget.
- [MCP Server](./mcp-server.md): the OAuth design, the configuration, the rules for tools and the files for AI agents.
- [Notifications and reminders](./notifications.md): how to add a notification kind or a reminder.
- [Remote Control Program](./remote-control-program/README.md): the connection between the game client and SAM, with the runtimes, the relay, the access layers and the consumers.
- [Search](./search.md): the search index, its permissions, and how to add a type of content.
- [Settings](./settings.md): the registry of the settings, their scopes, and how to add a setting.
