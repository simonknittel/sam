# Scripts

This app contains one-time database migration scripts, game-data import scripts, content-generation scripts and the script that fills the local search index.

## Usage

```sh
pnpm run build:scripts
cd apps/scripts

DATABASE_URL="postgresql://postgres:admin@localhost:5432/db" pnpm exec tsx src/migrations/011-role-assignments.ts
```

## Game data import

The scripts in `src/game_data/` import the crafting blueprints and their items that you extracted from the Star Citizen game files. See [docs/development/game-files-data-extraction.md](../../../docs/development/game-files-data-extraction.md) for the full extraction and import procedure.

## Wiki demo page

The script generates the Tiptap JSON for the "live demo page" of the wiki. The page uses most formatting options and embeds. Import the output file through the JSON import of the wiki (page menu; it requires `wiki;manage` for global wiki pages, while event wiki pages check the page's admin access instead).

```sh
pnpm run build:scripts
cd apps/scripts

pnpm exec tsx src/wiki/demo-content.ts --help
pnpm exec tsx src/wiki/demo-content.ts --out wiki-demo-content.json
```

Nodes that point to real records (page links, citizen mentions, images, the file attachment, the Google document, tag ids) default to documented placeholders. Replace the placeholders through CLI flags or after the import. Put the host of the generic iframe on the iframe allowlist of the wiki before the import; without this, the wiki rejects the import.

## Local search index

The script `src/search/synchronize-search-index.ts` fills the search index of the local stack. See [Search (Meilisearch)](../../../docs/development/setup-local-machine.md#search-meilisearch).

## Seed of the aUEC Wallet

The script fills a local dev database with the data of the aUEC Wallet, for example for the screenshots of its guide: five citizens with `remoteControlProgram;use`, the history of their wallet balance (LIVE over 130 days with a wipe, and some PTU sessions), their aUEC log entries, a live grant and a history grant to `Wallet_Pilot`, and five LIVE patches with the versions 9.x, which no real patch has. `Wallet_Pilot` (with data) and `New_Pilot` (with log entries, without a balance) are admins, thus the dev login lists them.

A run replaces the data of the previous run, with times relative to now. Use the port of the stack of your checkout (see `.agents/skills/run-app/SKILL.md`). The script refuses a `DATABASE_URL` with a host other than `localhost`, `127.0.0.1` or `::1`.

```sh
pnpm run build:scripts
cd apps/scripts

DATABASE_URL="postgresql://postgres:admin@localhost:5433/db" pnpm exec tsx src/dev/seed-auec-wallet.ts
```
