# Releases

There is a single branch (`main`). A push to `main` alone never deploys to production:

- Vercel only creates _preview_ deployments for pushes, and only for `feature/*` branches (see the [ignored build step](../../.vercel/ignore-step.sh)). The Production Branch of the project points to `production-gate`, a frozen branch with a ruleset that blocks all pushes. Vercel requires that the Production Branch exists in the repository.
- Only the [Release workflow](../../.github/workflows/release.yml) deploys the Lambda functions. As an alternative, start the [Deploy Lambda functions workflow](../../.github/workflows/deploy-lambda-functions.yml) manually.

## Release workflow

The [Release workflow](../../.github/workflows/release.yml) is the only procedure that deploys to production. First, it gives the release the next release number and creates the Git tag and the GitHub release `release-<number>` on the commit. The app shows the number and the short commit SHA in the footer of the dashboard. If this job fails, the workflow stops before it changes production. Then it runs three jobs in parallel:

- Send the `deploying` event to the `releases` channel of Soketi
- Deploy the Lambda functions to AWS
- Deploy the app to Vercel (through `vercel deploy --prod`; Vercel builds the app on its infrastructure with the production environment variables)

When the two deployments are complete, the workflow sends the `new` event to the `releases` channel of Soketi.

The two deployments do not depend on each other. If the Lambda job fails, the app deployment can still succeed. If Soketi does not confirm an event, the job of this event fails, but the deployments continue. Thus examine each job, not only the status of the run.

The workflow deploys the Lambda functions to the **test** AWS environment. A production AWS account does not exist yet, thus the test environment intentionally also operates as production (see [setup-test-and-production.md](./setup-test-and-production.md)).

Start the workflow manually through `Actions > Release > Run workflow` (see [Releases and rollbacks](#releases-and-rollbacks)).

### Release numbers

Each release gets a new number: the highest number of the `release-<number>` tags plus 1. Thus also a failed release, a rollback, and a second release of the same commit get their own number and tag. "Re-run all jobs" gives a new number. "Re-run failed jobs" keeps the number, because it does not run the first job again.

Do not delete the tag with the highest number: the next release then uses its number again.

## Notification triggers

The app and the Lambda functions send the notification triggers (`triggerNotificationsAfterSave()`), and the notification router parses them with the trigger schemas. The Release workflow deploys the app and the Lambda functions in parallel. For a change that the router of the release in production does not accept (a new trigger, a renamed trigger, a new required field):

1. Make the router accept the old and the new form.
2. Start the [Deploy Lambda functions workflow](../../.github/workflows/deploy-lambda-functions.yml) before the Release workflow, so that the router accepts the new form before the app sends it.
3. Remove the old form in a later release.

## Settings of the search index

The app and the index job (a Lambda function) deploy in parallel. Meilisearch refuses a search in a field that is not in `searchableAttributes` of `CONTENT_INDEX_SETTINGS`, and then the complete search fails. For a new field:

1. Start the [Deploy Lambda functions workflow](../../.github/workflows/deploy-lambda-functions.yml) before the Release workflow.
2. Wait for the next run of the index job (at most 5 minutes) and until Meilisearch processed the settings.
3. Start the Release workflow.

## Collab server

The wiki collaboration server is not part of the Release workflow. The [Build collab server workflow](../../.github/workflows/build-collab-server.yml) builds and pushes the `ghcr.io/simonknittel/sam-collab` image on each push to `main` that changes the collab server or its workspace dependencies. You can also start this workflow manually. In production, an externally managed host pins an image and runs the server.

The app and the collab server do not deploy together. For a change of the tokens between them, release the app first: the collab server closes each connection whose client does not send a token that it accepts.

## Relay service

The relay service of the [Remote Control Program](../architecture/remote-control-program/README.md) is not part of the Release workflow, like the collab server. The [Build relay server workflow](../../.github/workflows/build-relay-server.yml) builds and pushes the `ghcr.io/simonknittel/sam-relay` image on each push to `main` that changes the relay service or its workspace dependencies. The image has two tags: `latest` and the commit SHA. You can also start this workflow manually, for example on a branch. The workflow keeps the 5 newest images. In production, an externally managed host pulls this image and runs the service (see [Set up the relay service](./setup-test-and-production.md#10-set-up-the-relay-service-of-the-remote-control-program)).

To deploy a new version:

1. Apply the database migrations that the new version needs (see [Database migrations](#database-migrations)). The relay service uses the tables of the app.
2. Pin the deployment to the tag of the commit SHA, and restart the container. The relay service closes the connections of the runtimes at the stop, and the runtimes connect again after a random delay.
3. Make sure that `/health` answers.

The browser runtime is a part of the app. When a release of the app needs a new version of the relay service (for example a new message of the protocol, or a new rule for the access of the viewers), deploy the relay service first.

## Releases and rollbacks

Start the Release workflow manually. The `git_ref` input selects the commit that the workflow deploys:

- Keep the input empty to release the latest commit of `main`
- Enter an older commit SHA to roll back

## Database migrations

Database migrations are not part of the Release workflow. Apply them with the [Production database migrations workflow](../../.github/workflows/production-database-migrations.yml) or manually (see [Change the database schema](./changing-database-schema.md)).

By default, the Prisma client names all columns of a model in its queries. Thus a release that knows a column that the database does not have fails on the reads and the writes of that model. Example: with a missing column of `User`, the session callback fails on each request. A missing column of `AuditEvent` gives no error to the user: the audit writer only logs a failed write, thus the audit events are lost.

- **A migration that adds a column or a table:** apply it before the release that deploys the change. The release that is in production continues to operate if the new column is nullable or has a default value.
- **A migration that removes a column that is nullable or has a default value:** first release the app and, if it uses the model, the relay service without the field. Then apply the migration. The releases without the field operate while the column still exists, because their writes do not name it.
- **Any other migration that removes or renames a column or a table:** the release that is in production fails on that model from the moment of the migration. Start the Release workflow immediately after the migration.

## Node.js major update

Update to a new major version only after the start of its long-term support (LTS). Put these changes into one pull request: `pnpm-monorepo/.nvmrc`, the launch configuration of VS Code, `engines` of the app, the runtime of the Lambda functions (`terraform/*.tf`), the base images of the collab server and the relay service, and `@types/node`. The build script of the Lambda functions reads its esbuild target from `.nvmrc`.

1. Start the update when AWS Lambda has the runtime (see [Lambda runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html)) and Vercel supports the version (see [Node.js versions on Vercel](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)). Only `feature/*` branches get a preview deployment. From a different branch, the release is the first build on Vercel with the new version.
2. Build the images of the collab server and the relay service locally: the build workflows run only on `main`. The tags of the base images contain the Alpine version, which can be different for the new major version.
3. Make sure that the [terraform plan workflow](../../.github/workflows/terraform-plan.yml) of the pull request shows only the changes of the runtime, because the apply in step 5 applies everything on `main`. If the workflow does not accept the new runtime, update the AWS provider in the same pull request.
4. Merge the pull request.
5. Start the [terraform apply workflow](../../.github/workflows/terraform-apply.yml) with the environment `test` (also production, see [Release workflow](#release-workflow)). Do this before the release: the current code also operates on the new runtime, but code for the new esbuild target can fail on the old runtime.
6. Set the Node.js version in the settings of the Vercel project to the new major version (see [Set up Vercel](./setup-test-and-production.md#7-set-up-vercel)).
7. Start the Release workflow (see [Releases and rollbacks](#releases-and-rollbacks)).
8. Deploy the new images of the [collab server](#collab-server) and of the [relay service](#relay-service).
9. On each development machine, run `nvm install` in `pnpm-monorepo`.
