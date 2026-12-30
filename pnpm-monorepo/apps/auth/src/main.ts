import { OAuthResource } from "@sam-monorepo/application";
import { KillSwitchUnleashFlag } from "@sam-monorepo/domain";
import {
  createDiscordUserClient,
  createUnleashFlags,
  stopOnSignal,
  type HostProcess,
} from "@sam-monorepo/infrastructure";
import type { Telemetry } from "@sam-monorepo/infrastructure/service";
import { createAuthApplicationContext } from "./applicationContext.js";
import { createServer } from "./createServer.js";
import { createDiscordLogin } from "./discordLogin.js";
import type { AuthEnvironment } from "./env.js";
import { readSigningKeys } from "./signingKeys.js";

/** Without an answer in this time, the kill switches are off until the first answer */
const UNLEASH_READY_TIMEOUT_MILLISECONDS = 10_000;

/**
 * The kill switch of each resource (see
 * docs/architecture/authentication-service.md)
 */
const RESOURCE_KILL_SWITCHES: Readonly<
  Record<OAuthResource, KillSwitchUnleashFlag>
> = {
  [OAuthResource.Mcp]: KillSwitchUnleashFlag.DisableMcpServer,
  [OAuthResource.RemoteControlProgram]:
    KillSwitchUnleashFlag.DisableRemoteControlProgram,
};

interface AuthServiceOptions {
  readonly environment: AuthEnvironment;
  readonly host: HostProcess;
  /** Started before this module loads (see `index.ts`) */
  readonly telemetry: Telemetry;
}

/** Composes the service, starts it, and stops it at `SIGTERM` and `SIGINT` */
export const runAuthService = async ({
  environment,
  host,
  telemetry,
}: AuthServiceOptions) => {
  const { log } = host;

  const flags = createUnleashFlags({
    url: environment.UNLEASH_SERVER_API_URL,
    token: environment.UNLEASH_SERVER_API_TOKEN,
    appName: environment.UNLEASH_APP_NAME,
    refreshIntervalMilliseconds: environment.UNLEASH_REVALIDATE_SECONDS * 1000,
    log,
  });
  if (!(await flags.waitUntilReady(UNLEASH_READY_TIMEOUT_MILLISECONDS)))
    log.warn("Unleash did not answer in time: the kill switches are off");
  const isResourceTurnedOff = async (resource: OAuthResource) =>
    flags.isEnabled(RESOURCE_KILL_SWITCHES[resource]);

  const { context, isDatabaseAvailable, disconnectDatabase } =
    createAuthApplicationContext({
      environment,
      log,
      isRemoteControlProgramTurnedOff: () =>
        isResourceTurnedOff(OAuthResource.RemoteControlProgram),
    });

  const server = await createServer({
    context,
    signingKeys: await readSigningKeys(environment.AUTH_SIGNING_KEYS),
    cookieKeys: environment.AUTH_COOKIE_KEYS,
    discordLogin: createDiscordLogin(environment),
    discordUserClient: createDiscordUserClient({
      apiBaseUrl: environment.DISCORD_API_BASE_URL,
      guildId: environment.DISCORD_GUILD_ID,
    }),
    isResourceTurnedOff,
    isHealthy: isDatabaseAvailable,
  });

  await server.listen({ port: environment.PORT, host: "0.0.0.0" });
  log.info("The authentication service listens", { port: environment.PORT });

  stopOnSignal(host, async () => {
    await server.close();
    flags.close();
    await telemetry.shutdown();
    await disconnectDatabase();
  });
};
