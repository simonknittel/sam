# Set up test and production

## 1. Set up a PostgreSQL database

Create the production database. The server must have:

1. PostgreSQL 18 with TimescaleDB in the community edition, like the image of the `psql` service in [compose.yml](../../compose.yml). The Apache 2 edition (the image tags with `-oss`) has no compression and no continuous aggregates.
2. `timescaledb` in `shared_preload_libraries` (a change needs a restart of the server), and `timescaledb.telemetry_level = off`.
3. The extension in the database of SAM, before the first `prisma migrate deploy`. Only a superuser can create it: `CREATE EXTENSION IF NOT EXISTS timescaledb;`.
4. The user of the app as the owner of the database. With this user, the migrations create the extensions `pg_trgm` and `citext`.
5. A connection limit of the user of the app that is much higher than the normal use. Each process that uses the database keeps a pool of up to 10 connections (the default of `DATABASE_POOL_SIZE`): the app, the API service, the collab server, the relay service and each instance of a Lambda function.

## 2. Set up Cloudflare R2

The bucket holds the uploads of the users.

1. Create a bucket and turn on its public access. The public address is the value of `S3_PUBLIC_URL`. Each person who knows the address of a file can open it.
2. Add a CORS rule with the values of `rustfs-cors` in [compose.yml](../../compose.yml), because the browser uploads the files directly.
3. Create an API token that can read and write the objects of the bucket. The app gets its values as `S3_ACCOUNT_ID`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_BUCKET_NAME`. The Lambda function `midnight-automations` gets them from the SSM parameters below `/s3/`, and deletes the unused files with them.

## 3. Set up Mailgun

1. Create the API key `sinister-incorporated-aws-test` for outgoing email

## 4. Set up GitHub

1. Create these variables and secrets

   | Environment             | Variables                | Secrets                                              |
   | ----------------------- | ------------------------ | ---------------------------------------------------- |
   | (repository)            | `DOCKERHUB_USERNAME`     | `DOCKERHUB_TOKEN`                                    |
   | `terraform-test`        | `IAM_ROLE_ARN`, `TFVARS` |                                                      |
   | `lambda-functions-test` | `IAM_ROLE_ARN`           |                                                      |
   | `Production`            |                          | `DATABASE_URL`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` |

   Let only the branch `main` use the environment `Production` (in Settings/Environments/Production/Deployment branches and tags).

   Create `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` with `openssl rand -base64 32`. Do not change it: the IDs of the server actions depend on it, thus a new key makes the open tabs fail once after the next release. The image of the app contains the key, because the build writes it into its output.

2. Enable "Allow GitHub Actions to create and approve pull requests" in Settings/Actions/General/Workflow permissions

## 5. Set up AWS

> [!NOTE]
> SAM has only one AWS account: `sam-test`. It is also production, thus each workflow and each command with `test` changes production.

1. Create the AWS account `sam-test`

2. Add the profile to `~/.aws/config`

   ```ini
   [profile sam-test]
   sso_session = sam-sso
   sso_account_id = 220746603587
   sso_role_name = AdministratorAccess

   [sso-session sam-sso]
   sso_region = eu-central-1
   sso_start_url = https://simonknittel.awsapps.com/start
   ```

3. Create and deploy the setup stack with AWS CloudFormation
   1. `cd cloudformation`
   2. Create `test-parameters.json` and set its values
   3. `AWS_PROFILE=sam-test aws sso login`
   4. `AWS_PROFILE=sam-test aws --region eu-central-1 cloudformation deploy --template-file setup.yaml --stack-name setup --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM --tags ManagedBy=CloudFormation Repository=simonknittel/sam --parameter-overrides file://test-parameters.json`

To find the permissions that Terraform needs for a new resource, record its requests with [iamlive](https://github.com/iann0036/iamlive):

1. `iamlive --mode proxy --force-wildcard-resource --output-file policy.json --sort-alphabetical`
2. `HTTP_PROXY=http://127.0.0.1:10080 HTTPS_PROXY=http://127.0.0.1:10080 AWS_CA_BUNDLE=~/.iamlive/ca.pem AWS_CSM_ENABLED=true AWS_PROFILE=sam-test terraform plan -var-file="test.tfvars"`

## 6. Set up Terraform

1. `cd terraform`
2. Create `test.tfvars` and set its values (gitignored). The backend configuration is in `test.s3.tfbackend`.
3. Create the Terraform resources
   1. `AWS_PROFILE=sam-test aws sso login`
   2. `AWS_PROFILE=sam-test terraform init -backend-config=test.s3.tfbackend -reconfigure`
   3. `AWS_PROFILE=sam-test terraform apply -var-file="test.tfvars"`

## 7. Set up the app

1. Run the image `ghcr.io/simonknittel/sam-app` (see [Release workflow](./releasing.md#release-workflow)) as a container on a server. Pin the tag of a commit SHA with its digest, not `latest`. The container listens on port 3000.
2. Give the container a public host name with TLS. Put a reverse proxy in front of the container that shows a maintenance page while the container restarts.
3. Set the environment variables of the container. The container reads them when it starts. [env.ts](../../pnpm-monorepo/apps/app/src/env.ts) describes each variable and its default. `APP_BASE_URL` and `NEXTAUTH_URL` have the same value, the public address of the app. Keep the production values with the deployment of the server, not in this repository. Of the settings, only the key of the server actions (see [4. Set up GitHub](#4-set-up-github)), `RELEASE_NUMBER` and `COMMIT_SHA` go into the image.
4. Generate a **separate** `EMBED_JWT_PRIVATE_KEY` for production, not the key of the local machine (see [Embedded App Authentication](../architecture/embedded-app-authentication.md) and the generation command in [Set up the local machine](./setup-local-machine.md#embedded-app-authentication)). With one shared key, a local token can verify as a production token. If the variable is not set, the feature is disabled.
5. Collect the output of the container: the app writes its logs there. To send the traces over OTLP, set `ENABLE_INSTRUMENTATION` and the `OTEL_EXPORTER_OTLP_*` variables (see [Tracing and logs](./setup-local-machine.md#tracing-and-logs-opentelemetry)).
6. If a firewall in front of the app blocks the requests without a browser, let the paths that a machine calls pass, for example `/.well-known/`, `/api/remote-control-program/desktop-companion/` and `/api/changelog/tracked-entries`. Do this before the release that adds such a path.

## 8. Set up the monthly budget report

Terraform cannot create the budget report. Create it in the AWS console:

- Budget report name: `Total monthly costs`
- Select budgets: `Total monthly budget`
- Report frequency: `Monthly`
- Day of month: `1`

## 9. Optional: Set up a Grafana for the statistics dashboard

The statistics page shows a Grafana dashboard in a frame. Without a Grafana,
the page shows a note. A Grafana that shows the dashboard must have:

1. The settings of [grafana/grafana.ini](../../grafana/grafana.ini), and the
   Grafana version of the `grafana` service in [compose.yml](../../compose.yml).
   Replace the `$__env{...}` values: `root_url` is the public HTTPS URL of
   the Grafana, `SAM_GRAFANA_APP_ORIGIN` is the origin of SAM, and
   `SAM_GRAFANA_APP_BASE_URL` is the base URL of SAM (`APP_BASE_URL`,
   the issuer of the tokens). Replace `jwk_set_value` with
   `jwk_set_url = <base URL of SAM>/.well-known/jwks.json`: Grafana then
   loads the public key from SAM over HTTPS. The Grafana has no admin, no
   login form and no anonymous access. Each citizen gets an account with the
   role Viewer at the first visit.
2. The database role `sam_statistics_grafana`. Run
   [statistics-reader-role.sql](../../pnpm-monorepo/packages/database/prisma/statistics-reader-role.sql)
   as a superuser in the database of SAM (its comments give the conditions:
   the role of the app owns the schema `statistics`, and the extension
   `timescaledb` exists), and set a password of this environment:
   `ALTER ROLE sam_statistics_grafana PASSWORD '<password>'`.
   Each viewer can send any SQL to the data source. The role can only read
   the views of the schema `statistics`. The file also removes rights that
   PostgreSQL and TimescaleDB give to PUBLIC (advisory locks, WAL messages,
   large objects, temporary tables, and the functions that make, change or
   run a job or a policy of TimescaleDB) and gives them to the role of the
   app. A different role that needs them needs its own `GRANT`.
   - A viewer can change the role defaults and the password of the role.
     Therefore, run the file again at each deploy, and set the password
     again. The file removes the role defaults that a viewer changed.
     Also run it again after an update of the extension `timescaledb`.
   - Let the role log in only from the network of the Grafana: a
     `pg_hba.conf` rule with the address range of that network. A changed
     password is then useless outside this network.
   - PostgreSQL has no memory limit for each role. Therefore, one query of a
     viewer can make a backend allocate much memory. Isolate the data source
     (a separate PostgreSQL), limit the memory of a backend, or accept the
     risk.
3. A PostgreSQL data source with the UID `sam-statistics-postgres` that
   logs in with this role and that a user cannot edit (example:
   [grafana/provisioning/datasources/statistics.yaml](../../grafana/provisioning/datasources/statistics.yaml)).
   It opens at most the connection limit of the role (`maxOpenConns`, 10 or
   less), and it closes a connection after 60 seconds
   (`connMaxLifetime: 60`). This ends the session settings that a viewer can
   change with `SET`.
4. The dashboard file
   [grafana/dashboards/statistics.json](../../grafana/dashboards/statistics.json)
   (UID `sam-statistics`) from a fixed commit of this repository, through a
   file provider that does not permit changes in the user interface
   (example:
   [grafana/provisioning/dashboards/statistics.yaml](../../grafana/provisioning/dashboards/statistics.yaml)).
   A change of the dashboard goes live when you update the file.

Then set `STATISTICS_GRAFANA_URL` for the app (see
[7. Set up the app](#7-set-up-the-app)). The value is the origin of the
Grafana (scheme, host and port, for example
`https://statistics.example.com`), without a path and without a user name
or password. The page also needs `EMBED_JWT_PRIVATE_KEY`.

## 10. Set up the relay service of the Remote Control Program

The browser runtime of the
[Remote Control Program](../architecture/remote-control-program/README.md) uploads its
data to the relay service. Without a relay service, the browser runtime
works only on the machine.

1. Run the image `ghcr.io/simonknittel/sam-relay` (see
   [Releases](./releasing.md#relay-service)) as **one** container: the
   relay service keeps its connections and batches in memory. Pin the tag
   of a commit SHA, not `latest`. The container listens on port 5220. Set a
   memory limit for the container (production: 768 MB): the heap of Node.js
   gets 60 percent of it.
2. Give the container a public host name with TLS, for example
   `sam-relay.example.com`. The proxy in front of the container must pass
   the WebSocket upgrade of the path `/`, must keep an open WebSocket
   connection for longer than the heartbeat interval of the runtimes, and
   must pass `GET /health`, `POST /internal/disconnect-user`,
   `POST /internal/request-action`, `POST /internal/watch-leases-changed`
   and `POST /internal/read-newest-live-frame`. Without the last two, the
   live data starts up to 20 seconds late. The app calls the internal endpoints
   with a short-lived token that the relay service verifies. The answer of
   `request-action` takes up to 12 seconds: it waits for the result of the
   game action. The
   relay service does not limit the connections for each IP address, thus
   the proxy must limit the open connections and the new connections for
   each address. All requests of the app can come from one address, and each
   open Game Telemetry Inspector with raw data makes one every 2 seconds.
   Thus the internal endpoints need a higher limit than the WebSocket
   connections.
3. Set the environment variables of the container.
   [env.ts](../../pnpm-monorepo/apps/relay/src/env.ts) describes each variable
   and its default. In production:
   - `DATABASE_URL`: the database of the app. Apply each migration before
     you deploy an image that needs it.
   - `APP_BASE_URL`: the `APP_BASE_URL` of the app, the issuer of
     the tokens. The relay service reads the public key set at
     `<APP_BASE_URL>/.well-known/jwks.json`. The key of the app is in
     [7. Set up the app](#7-set-up-the-app).
   - `PUSHER_CHANNELS_*`: the Soketi app of the app, thus the values of
     `PUSHER_CHANNELS_*` of the app. `PUSHER_CHANNELS_HOST` is a host name without a scheme. For a
     host with TLS, set `PUSHER_CHANNELS_USE_TLS=true` and the port with
     TLS.
   - `PUSHER_CHANNELS_MAXIMUM_EVENT_PAYLOAD_KILOBYTES`: the largest event
     that the Soketi accepts. Set the limit explicitly on the Soketi too,
     with the same value, so that a different default of a new Soketi
     version does not change it. For the Soketi 1.x version of
     [compose.yml](../../compose.yml), the variable is
     `SOKETI_EVENT_MAX_SIZE_IN_KB` (default: 100). A value
     `max_event_payload_in_kb` of the app in the app store of the Soketi
     (for example a database) has priority over this variable.
   - `UNLEASH_*`: the Unleash of the app, with a backend token. The relay
     service reads the flags of the Remote Control Program.
   - `OTEL_EXPORTER_OTLP_ENDPOINT`: the OTLP endpoint for the metrics and
     the spans of the relay service. The logs go to the output of the
     container. Set up the alerts in Grafana (see
     [Operations and tests](../architecture/remote-control-program/README.md#operations-and-tests)).
4. Make sure that `/health` answers, and that the relay service closes a
   WebSocket connection without a valid token.
5. Set `RELAY_URL` for the app (for example `wss://sam-relay.example.com`).
   The app sends the internal requests to the same host with HTTPS, or to
   `RELAY_INTERNAL_URL` if you set it.

## 11. Set up the search index

The searches of the app need a Meilisearch (see
[Search](../architecture/search.md)). Without it, they show an error. Do the
steps in this order, and release the app only after the last step: else the
searches show an error or find nothing.

1. Run the image of [compose.yml](../../compose.yml) with a master key and with
   a public host name with TLS. The language model of the hits by meaning needs
   5 GB of memory. The container downloads the model from Hugging Face, thus
   keep the home directory of the container in a volume.
2. The proxy in front of the container must pass these paths: `/multi-search`,
   `/tasks`, and for each of the indexes `sam_content` and `sam_passages` the
   paths `/indexes/<index>/settings`, `/indexes/<index>/documents`,
   `/indexes/<index>/documents/fetch` and
   `/indexes/<index>/documents/delete-batch`. A web application firewall must
   accept the methods `PUT` and `PATCH` and JSON bodies of up to 2 MB with up to
   1,000 values.
3. Make two API keys for the two indexes. Do not use the master key in the app
   or in the job.
   - The key of the app: `search`
   - The key of the job: `documents.add`, `documents.delete`, `documents.get`,
     `indexes.create`, `settings.update` and `tasks.get`
4. Add `search_index_environment_variables` (see
   [variables.tf](../../terraform/variables.tf)) to the tfvars file and to the
   GitHub variable `TFVARS`, and apply Terraform. Then write the key of the job
   into the SSM parameter `/meilisearch/index_key`. The function reads the key
   only when it starts: after a later change of the key, deploy the function
   again.
5. Run the workflow "Deploy Lambda functions". The first run of the function
   `search-index` fills the index. The hits by meaning are complete after
   approximately 20 minutes.
6. Make sure that the key of the app works: a server can ban a client that sends
   many requests with a wrong key. Then set `MEILISEARCH_URL` and
   `MEILISEARCH_SEARCH_KEY` (the key of the app) for the app. An app in the
   same network as Meilisearch can use an internal address (see
   [env.ts](../../pnpm-monorepo/apps/app/src/env.ts)). The function needs the
   public address.

## 12. Set up the API service

The app needs the API service for some modules, for example the penalty points. The AI agents and the desktop companion use its public paths.

1. Run the image `ghcr.io/simonknittel/sam-api` (see [Releases](./releasing.md#api-service)). Pin the tag of a commit SHA, not `latest`. The container listens on port 5230 and does not write to its file system. Set a memory limit for the container: the heap of Node.js gets 60 percent of it.
2. Put the container into a private network with the app, the database, the relay service and the authentication service.
3. Give it a public host name with TLS. The proxy passes only these paths: `/mcp`, `/remote-control-program/`, `/ai-agents/` and `/.well-known/`. The other paths are only for the private network. The proxy limits the requests of each IP address, because the service has no limit of its own.
4. Set the environment variables of the container. [env.ts](../../pnpm-monorepo/apps/api/src/env.ts) describes each variable and its default. In production:
   - `DATABASE_URL`: the database of the app. `DATABASE_POOL_SIZE` is the maximum number of its connections (default: 10).
   - `APP_BASE_URL`: the `APP_BASE_URL` of the app.
   - `API_SERVICE_CREDENTIAL`: a secret that you make with `openssl rand -hex 32`.
   - `API_PUBLIC_URL` and `AUTH_PUBLIC_URL`: the public addresses of this service and of the [authentication service](#13-set-up-the-authentication-service). `AUTH_JWKS_URL` is the address of the signing keys in the private network, for example `http://sam-auth:5240/.well-known/jwks.json`.
   - `DISCORD_GUILD_ID`, `DISCORD_TOKEN` and the `S3_*` variables: the values of the app. The service does not start without them.
   - `EMBED_JWT_PRIVATE_KEY` and the `RELAY_*` variables: the values of the app. Without them, the desktop companion cannot connect.
   - The `COLLAB_*`, `MEILISEARCH_*`, `PUSHER_CHANNELS_*` and `UNLEASH_*` variables: the values of the app. Without them, the MCP tools do not have these functions.
   - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_EVENT_BUS_ARN`: the values of the app. Without them, the service sends no notifications.
   - `OTEL_EXPORTER_OTLP_ENDPOINT`: the OTLP endpoint for the traces.
5. Make sure that `/health` answers.
6. Set `API_URL` (for example `http://sam-api:5230`), `API_PUBLIC_URL`, `AUTH_PUBLIC_URL` and the same `API_SERVICE_CREDENTIAL` for the app. The app does not start without them.

## 13. Set up the authentication service

The AI agents and the desktop companion sign in through the [authentication service](../architecture/authentication-service.md).

1. Run the image `ghcr.io/simonknittel/sam-auth`, like the image of the API service. The container listens on port 5240.
2. Give it a public host name with TLS. The address is permanent, because each client stores it. The proxy passes the paths of the table [Endpoints](../architecture/authentication-service.md#endpoints) and limits the requests of each IP address, because the service has no limit of its own.
3. Add `<address of the authentication service>/login/discord/callback` to the OAuth2 redirects of the Discord application of the app.
4. Set the environment variables of the container. [env.ts](../../pnpm-monorepo/apps/auth/src/env.ts) describes each variable and its default. In production:
   - `DATABASE_URL`, `APP_BASE_URL`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_GUILD_ID` and the `UNLEASH_*` variables: the values of the app.
   - `AUTH_PUBLIC_URL` and `API_PUBLIC_URL`: the public addresses of the two services. The app and the API service need the same two values.
   - `AUTH_SIGNING_KEYS`: a private key that you make with `openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 | openssl base64 -A`. Each environment must have its own key.
   - `AUTH_COOKIE_KEYS`: a secret that you make with `openssl rand -hex 32`.
   - `OTEL_EXPORTER_OTLP_ENDPOINT`: the OTLP endpoint for the traces.
5. Make sure that `/health` and `/.well-known/oauth-authorization-server` answer.

To replace the signing key without an interruption:

1. Add the new key at the end of `AUTH_SIGNING_KEYS`, separated with a comma, and restart the service.
2. After 10 minutes, when the API service knows the new key, put the new key first, and restart the service.
3. After 1 hour, when the last token of the old key expired, remove the old key.
