# Development

The guides for the work on the repository. The architecture and the systems are in [docs/architecture](../architecture/README.md).

- [Set up the local machine](./setup-local-machine.md): the requirements, the setup and the optional services of the local stack.
- [Set up test and production](./setup-test-and-production.md): the setup of the services of the deployed environments.
- [Releases](./releasing.md): the release workflow, the separate deployments and the order of a rollout.
- [Code conventions](./code-conventions.md): the server actions, the immutable definitions, the guides of the apps and the changelog entries.
- [Change the database schema](./changing-database-schema.md): the steps for a migration and the database rules outside of the Prisma models.
- [Mirror the database](./mirror-database.md): copy the production database to the local machine or to the stage database.
- [Dependency updates](./dependency-updates.md): the held versions, the versions that are in more than one file, and the known problems of updates.
- [Sync the .env files with Bitwarden](./sync-env-files-with-bitwarden.md): copy the local `.env` files to Bitwarden and back.
- [Extract data from the game files](./game-files-data-extraction.md): extract the data of the Star Citizen game files and import it.
