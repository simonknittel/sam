import { stopOnSignal, type HostProcess } from "@sam-monorepo/infrastructure";
import { createRelayApplicationContext } from "./applicationContext.js";
import { createFeedEntryDelivery } from "./delivery/index.js";
import type { RelayEnvironment } from "./env.js";
import {
  createProgramSwitch,
  createUnleashProgramSwitch,
  type ProgramSwitch,
} from "./programSwitch.js";
import { createRelayServer } from "./relayServer.js";
import type { Telemetry } from "./telemetry.js";
import { MILLISECONDS_PER_SECOND } from "./time.js";

/** Soketi counts 1 KB as 1,024 bytes */
const BYTES_PER_KILOBYTE = 1_024;

/**
 * The relay service accepts connections after the first answer of Unleash,
 * thus a runtime cannot connect while the program is off. Without an answer
 * in this time, the program is on until the first answer (the kill switches
 * of the app also default to on).
 */
const UNLEASH_READY_TIMEOUT_MILLISECONDS = 10_000;

interface RelayServiceOptions {
  readonly environment: RelayEnvironment;
  readonly host: HostProcess;
  /** Started before this module loads (see `index.ts`) */
  readonly telemetry: Telemetry;
}

/** Composes the relay service, starts it, and stops it at `SIGTERM` and `SIGINT` */
export const runRelayService = async ({
  environment,
  host,
  telemetry,
}: RelayServiceOptions) => {
  const { log } = host;
  const {
    UNLEASH_SERVER_API_URL: unleashUrl,
    UNLEASH_SERVER_API_TOKEN: unleashToken,
  } = environment;
  let programSwitch: ProgramSwitch;
  if (unleashUrl && unleashToken) {
    const unleashProgramSwitch = createUnleashProgramSwitch({
      url: unleashUrl,
      token: unleashToken,
      appName: environment.UNLEASH_APP_NAME,
      refreshIntervalMilliseconds:
        environment.UNLEASH_REVALIDATE_SECONDS * MILLISECONDS_PER_SECOND,
      log,
    });
    if (
      !(await unleashProgramSwitch.waitUntilReady(
        UNLEASH_READY_TIMEOUT_MILLISECONDS,
      ))
    )
      log.warn(
        "Unleash did not answer in time: the program is on until its first answer",
      );
    programSwitch = unleashProgramSwitch;
  } else {
    log.warn("No Unleash is configured: the program is on");
    programSwitch = createProgramSwitch();
  }

  const { context, keySet, isDatabaseAvailable, disconnectDatabase } =
    createRelayApplicationContext({ environment, log, programSwitch });

  const maximumEventPayloadBytes =
    environment.PUSHER_CHANNELS_MAXIMUM_EVENT_PAYLOAD_KILOBYTES *
    BYTES_PER_KILOBYTE;
  const server = createRelayServer({
    context,
    feedEntryDelivery: createFeedEntryDelivery({
      context,
      maximumEventPayloadBytes,
    }),
    maximumEventPayloadBytes,
    programSwitch,
    keySet,
    isDatabaseAvailable,
    appOrigin: new URL(environment.APP_ORIGIN ?? environment.APP_BASE_URL)
      .origin,
  });

  const port = await server.listen(environment.PORT);
  log.info("The relay service listens", { port });

  stopOnSignal(host, async () => {
    await server.close();
    programSwitch.close();
    await telemetry.shutdown();
    await disconnectDatabase();
  });
};
