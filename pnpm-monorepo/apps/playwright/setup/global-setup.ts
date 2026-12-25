import {
  CreateBucketCommand,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { GenericContainer, Network, Wait } from "testcontainers";
import { runCommand } from "./processes";
import {
  appDirectory,
  appDummyEnvironment,
  collabImageTag,
  meilisearchContainerPort,
  meilisearchImage,
  meilisearchMasterKey,
  monorepoRoot,
  postgresCommand,
  postgresEnvironment,
  postgresImage,
  postgresNetworkAlias,
  postgresPassword,
  postgresUser,
  relayImageTag,
  rustfsImage,
  s3AccessKeyId,
  s3AnonymousReadPolicy,
  s3BucketName,
  s3ContainerPort,
  s3CorsConfiguration,
  s3Environment,
  s3SecretAccessKey,
  soketiContainerEnvironment,
  soketiContainerPort,
  soketiEnvironment,
  soketiHostPort,
  soketiImage,
  soketiNetworkAlias,
  templateDatabase,
  unleashAdminToken,
  unleashBackendToken,
  unleashContainerPort,
  unleashDatabase,
  unleashImage,
  unleashNetworkAlias,
  writeStackState,
} from "./stack";

const execFileAsync = promisify(execFile);

const imageExists = async (imageTag: string) => {
  try {
    await execFileAsync("docker", ["image", "inspect", imageTag]);
    return true;
  } catch {
    return false;
  }
};

/**
 * `docker build` (instead of testcontainers' image build) so the BuildKit
 * layer cache is shared with the builds of `sam-collab` and `sam-relay` of
 * the dev stack.
 */
const buildImage = (hostDirectory: string, imageTag: string) =>
  runCommand(
    "docker",
    [
      "build",
      "--file",
      path.join("apps", hostDirectory, "Dockerfile"),
      "--tag",
      imageTag,
      ".",
    ],
    { cwd: monorepoRoot, label: `${hostDirectory} image build` },
  );

const buildApp = (templateDatabaseUrl: string, s3Port: number) =>
  runCommand("pnpm", ["--filter", "@sam-monorepo/app", "run", "build"], {
    cwd: monorepoRoot,
    env: {
      ...appDummyEnvironment,
      ...s3Environment(s3Port),
      ...soketiEnvironment,
      DATABASE_URL: templateDatabaseUrl,
    },
    label: "app build",
  });

const BUCKET_BOOTSTRAP_ATTEMPTS = 5;

/**
 * The same setup as the rustfs-bootstrap service of the dev stack
 * (compose.yml), because buckets are not auto-created on the first PUT.
 */
const bootstrapUploadsBucket = async (s3Port: number) => {
  const client = new S3Client({
    // The default region of RustFS. It creates a bucket only in its own region.
    region: "us-east-1",
    endpoint: `http://localhost:${s3Port}`,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: s3AccessKeyId,
      secretAccessKey: s3SecretAccessKey,
    },
  });

  try {
    for (let attempt = 1; ; attempt++) {
      try {
        try {
          await client.send(new CreateBucketCommand({ Bucket: s3BucketName }));
        } catch (error) {
          // A previous attempt may have gotten this far already
          if (
            !(error instanceof Error) ||
            error.name !== "BucketAlreadyOwnedByYou"
          )
            throw error;
        }
        await client.send(
          new PutBucketPolicyCommand({
            Bucket: s3BucketName,
            Policy: s3AnonymousReadPolicy,
          }),
        );
        await client.send(
          new PutBucketCorsCommand({
            Bucket: s3BucketName,
            CORSConfiguration: s3CorsConfiguration,
          }),
        );
        return;
      } catch (error) {
        if (attempt === BUCKET_BOOTSTRAP_ATTEMPTS) throw error;
        await sleep(500 * attempt);
      }
    }
  } finally {
    client.destroy();
  }
};

const globalSetup = async () => {
  const skipBuild = process.env.PLAYWRIGHT_SKIP_BUILD === "1";

  console.log("[stack] Starting RustFS…");
  const rustfs = await new GenericContainer(rustfsImage)
    .withEnvironment({
      RUSTFS_ACCESS_KEY: s3AccessKeyId,
      RUSTFS_SECRET_KEY: s3SecretAccessKey,
    })
    .withExposedPorts(s3ContainerPort)
    .withWaitStrategy(Wait.forHttp("/health", s3ContainerPort))
    .start();
  const s3Port = rustfs.getMappedPort(s3ContainerPort);
  await bootstrapUploadsBucket(s3Port);

  const network = await new Network().start();

  console.log("[stack] Starting Postgres…");
  const postgres = await new PostgreSqlContainer(postgresImage)
    .withCommand(postgresCommand)
    .withEnvironment(postgresEnvironment)
    .withNetwork(network)
    .withNetworkAliases(postgresNetworkAlias)
    .withUsername(postgresUser)
    .withPassword(postgresPassword)
    .withDatabase(templateDatabase)
    .start();

  const templateDatabaseUrl = postgres.getConnectionUri();

  const createUnleashDatabase = await postgres.exec([
    "psql",
    "--username",
    postgresUser,
    "--dbname",
    templateDatabase,
    "--command",
    `CREATE DATABASE "${unleashDatabase}"`,
  ]);
  if (createUnleashDatabase.exitCode !== 0)
    throw new Error(
      `Creating the Unleash database failed: ${createUnleashDatabase.output}`,
    );

  console.log("[stack] Applying migrations to the template database…");
  await runCommand(
    "pnpm",
    [
      "--filter",
      "@sam-monorepo/database",
      "exec",
      "prisma",
      "migrate",
      "deploy",
    ],
    {
      cwd: monorepoRoot,
      env: { DATABASE_URL: templateDatabaseUrl },
      label: "prisma migrate deploy",
    },
  );

  const builds: Promise<void>[] = [];

  if (skipBuild) {
    if (!existsSync(path.join(appDirectory, ".next", "BUILD_ID")))
      throw new Error(
        "PLAYWRIGHT_SKIP_BUILD=1 but the app has never been built — run once without the flag",
      );
    for (const imageTag of [collabImageTag, relayImageTag])
      if (!(await imageExists(imageTag)))
        throw new Error(
          `PLAYWRIGHT_SKIP_BUILD=1 but the image ${imageTag} does not exist — run once without the flag`,
        );
    console.log(
      "[stack] Skipping the builds of the app and the images (PLAYWRIGHT_SKIP_BUILD=1)",
    );
  } else {
    console.log(
      "[stack] Building the app, the collab image and the relay image…",
    );
    builds.push(
      buildApp(templateDatabaseUrl, s3Port),
      buildImage("collab", collabImageTag),
      buildImage("relay", relayImageTag),
    );
  }

  // Its startup migrations take a while, so it starts alongside the builds
  console.log("[stack] Starting Unleash…");
  const unleashStart = new GenericContainer(unleashImage)
    .withNetwork(network)
    .withNetworkAliases(unleashNetworkAlias)
    .withEnvironment({
      DATABASE_URL: `postgres://${postgresUser}:${postgresPassword}@${postgresNetworkAlias}:5432/${unleashDatabase}`,
      DATABASE_SSL: "false",
      INIT_BACKEND_API_TOKENS: unleashBackendToken,
      INIT_ADMIN_API_TOKENS: unleashAdminToken,
    })
    .withExposedPorts(unleashContainerPort)
    .withWaitStrategy(Wait.forHttp("/health", unleashContainerPort))
    .withStartupTimeout(120_000)
    .start();

  // The browser connects to the host port that the build inlines (see
  // soketiHostPort), and the relay containers to the network alias
  console.log("[stack] Starting Soketi…");
  const soketiStart = new GenericContainer(soketiImage)
    .withNetwork(network)
    .withNetworkAliases(soketiNetworkAlias)
    .withEnvironment(soketiContainerEnvironment)
    .withExposedPorts({ container: soketiContainerPort, host: soketiHostPort })
    .withWaitStrategy(Wait.forHttp("/ready", soketiContainerPort))
    .start();

  console.log("[stack] Starting Meilisearch…");
  const meilisearchStart = new GenericContainer(meilisearchImage)
    .withEnvironment({
      MEILI_MASTER_KEY: meilisearchMasterKey,
      MEILI_NO_ANALYTICS: "true",
    })
    .withExposedPorts(meilisearchContainerPort)
    .withWaitStrategy(Wait.forHttp("/health", meilisearchContainerPort))
    .start();

  const [unleash, soketi, meilisearch] = await Promise.all([
    unleashStart,
    soketiStart,
    meilisearchStart,
    ...builds,
  ]);

  writeStackState({
    postgresHost: postgres.getHost(),
    postgresPort: postgres.getMappedPort(5432),
    networkName: network.getName(),
    s3Port,
    unleashPort: unleash.getMappedPort(unleashContainerPort),
    meilisearchPort: meilisearch.getMappedPort(meilisearchContainerPort),
  });

  console.log("[stack] Ready");

  return async () => {
    await meilisearch.stop();
    await soketi.stop();
    await unleash.stop();
    await postgres.stop();
    await rustfs.stop();
    await network.stop();
  };
};

export default globalSetup;
