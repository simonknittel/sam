# Migration to the Remote Control Program

> [!NOTE]
> This document describes the way from the state of SAM in 2026-11 to the architecture in [Remote Control Program](./README.md). Each step gets its own implementation plan. The order of the steps can change. When all steps are done, remove this document. The architecture document stays.

In this document, "decision 13 of the architecture" refers to the [decisions of the architecture](./README.md#decisions).

## Order of the steps

1. **Database:** PostgreSQL with TimescaleDB (decision 13 of the architecture). Done on 2026-11-21 ([#2252](https://github.com/simonknittel/sam/pull/2252)).
2. **Foundation and Log Analyzer:** the relay service, the browser runtime with the log file connector, and the Log Analyzer as a control UI. Done on 2026-11-26.
3. **Desktop companion with the log file connector:** the desktop companion as a program for the owner only (decision 32 of the architecture), version 2 of the protocol, and the game environment and the build number of each log entry. Done on 2026-11-28 (`release-1485`).
4. **gRPC connector, states and lineup status:** Done.
   - The gRPC connector of the desktop companion as a pass-through: it uploads the frames of the gRPC interface without a change, with the game environment, the build number and the game version (see [The gRPC connector](./README.md#the-grpc-connector) and [The gRPC interface of the game client](./grpc-interface.md)).
   - The versioned field mappings of SAM by game version, with mapping version 1 for LIVE 4.10.3 (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)).
   - The states `player_status` and `wallet_balance`, their history and the raw frames (see [History](./README.md#history)).
   - The lineup status (see [Lineup status](./README.md#lineup-status)).
   - The grantee kind "Event participants" for the live grants, with the preset "until the end of the event" (see [Remote access layer](./README.md#remote-access-layer)).
   - The aUEC Wallet, the first control UI of the history of a state. It shows the history of `wallet_balance` and the log entries that concern aUEC (see [aUEC Wallet](./README.md#auec-wallet)).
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

## Items outside of the steps

These parts of the architecture are not a part of a step. Each has its own issue:

- The field mapping of the PTU 5.0, when its gRPC server is on again ([#TODO-ptu-5-0-mapping](https://github.com/simonknittel/sam/issues/TODO-ptu-5-0-mapping)).
- More states from the gRPC interface when tests show the meaning of their fields: the death and "downed" from `events`, and the weapons ([#TODO-more-states](https://github.com/simonknittel/sam/issues/TODO-more-states)).
- The access requests with their notification ([#TODO-access-requests](https://github.com/simonknittel/sam/issues/TODO-access-requests)).
- The suggestion in the lineup to share the own status ([#TODO-lineup-share-suggestion](https://github.com/simonknittel/sam/issues/TODO-lineup-share-suggestion)).
- A field for the class name of the game on the manufacturers, the series and the variants of the fleet catalog, for the name of the vehicle in the lineup status and the required variants (see [Ideas](./README.md#ideas), [#TODO-fleet-class-name](https://github.com/simonknittel/sam/issues/TODO-fleet-class-name)).
