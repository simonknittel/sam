# Migration to the Remote Control Program

> [!NOTE]
> This document describes the way from the state of SAM in 2026-11 to the architecture in [Remote Control Program](./README.md). Each step gets its own implementation plan. The order of the steps can change. When all steps are done, remove this document. The architecture document stays.

In this document, "decision 13 of the architecture" refers to the [decisions of the architecture](./README.md#decisions).

## Order of the steps

1. **Database:** PostgreSQL with TimescaleDB (decision 13 of the architecture). Done on 2026-11-21 ([#2252](https://github.com/simonknittel/sam/pull/2252)).
2. **Foundation and Log Analyzer:** the relay service, the browser runtime with the log file connector, and the Log Analyzer as a control UI. Done on 2026-11-26.
3. **Desktop companion with the log file connector:** the desktop companion as a program for the owner only (decision 32 of the architecture), version 2 of the protocol, and the game environment and the build number of each log entry. Done on 2026-11-28 (`release-1485`).
4. **gRPC connector, states and lineup status:**
   - Done for LIVE 4.10.3 and only for the owner on 2026-11-29 (`release-1486`): the gRPC connector of the desktop companion with the states `player_vitals`, `ship_status` and `wallet_balance`, their history, and the lineup status (see [The gRPC connector](./README.md#the-grpc-connector), [Lineup status](./README.md#lineup-status) and [The gRPC interface of the game client](./grpc-interface.md)).
   - Open:
     - The PTU 5.0 with its own message definitions, and the versioning of the states between game environments and builds.
     - The detection of the running process of the game client in the desktop companion. The gRPC connector uses it for its connection, and for the game environment and the build number of the running game (decision 17 of the architecture). The UI of the desktop companion shows the detected game. The log file connector does not use it. Until then, only the owner uses the gRPC connector (decision 39 of the architecture).
     - The check of `USER.cfg` when the owner turns on the gRPC connector, and the change of the file after the consent of the owner (see [Desktop companion](./README.md#desktop-companion)). Then the gRPC connector also takes the port from the file. Until then, it uses the port 2942 of its instructions.
     - More states from the gRPC interface when tests show the meaning of their fields, for example the death states from `events` and the weapons (see the [field map](./grpc-interface.md#field-map-of-live-4103)).
     - The grantee kind "Event participants" with the preset "until the end of the event", and the access requests with their notification. The lineup status is the first control UI that knows whose data it wants, thus the access requests come with it: until then, only the owner makes grants.
     - The suggestion in the lineup to share the own status, from step 5.
     - A new field for the class name of the game on the manufacturers, the series and the variants of the fleet catalog, for the name of the vehicle in the lineup status and the required variants (see [Ideas](./README.md#ideas)).
     - The hourly counts of the state uploads as audit events. Until then, only the metrics of the relay service count them.
   - Still no distribution of the program: only the owner of SAM uses it, with builds from the private repository (decision 32 of the architecture).
5. **Public distribution of the desktop companion:**
   - The releases of the desktop companion: the versions, the GitHub releases, the signature of the updates with a key that only the release process holds, and the update function of the program with the consent of the owner (see [Desktop companion](./README.md#desktop-companion)).
   - The repository of the desktop companion becomes public, with a license.
   - Reproducible builds also for Linux and the AppImage, and the hash and the manifest of each release (decision 38 of the architecture).
   - A smaller program file: a separate Cargo profile only for the published builds, with its options measured on Windows. The continuous integration keeps the fast default profile.
   - Windows: the portable `.exe` without a code signing certificate (decision 25 of the architecture), and a guide for the warning of Windows at the first start. Linux: the AppImage as an experimental release, which the UI of SAM does not show or name (decision 3 of the architecture).
   - In SAM: the download in the sub-tab of the desktop companion, the matrix of the start tab, the guides and an entry in the changelog.
6. **Actions:** the down channel, the action lifecycle, "ask each time", the action log, and the first action through the gRPC interface.
7. **AI agents:** the MCP read tools first, the action tool later.

## Changes of the existing data

- **The grants start from zero.** The release of the live grants and the history grants (decisions 30 and 31 of the architecture) revokes all grants that are not revoked yet. No grant changes to a live grant or a history grant. A SQL migration sets the time of the revocation, without a revoking citizen and without audit events, because no person revoked the grants. After the release, only the owner reads the own data until the owner makes new grants. The changelog of SAM tells the users.
