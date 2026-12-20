import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  CAPABILITY_CATALOG,
  CONNECTOR_CATALOG,
  ConnectorId,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { monorepoRoot } from "../setup/stack";
import type { TestCitizen } from "./factories";

/**
 * The current states of the game. The relay service writes them for a
 * `grpc_frame_block` upload of the desktop companion, which the tests do not run.
 */

type CurrentStates = Partial<Record<StateCapabilityId, object>>;

/** The shared test data: frames of the game with the values of their states */
const GRPC_FRAME_FIXTURES = JSON.parse(
  readFileSync(
    path.join(
      monorepoRoot,
      "..",
      "remote-control-program-fixtures",
      "grpc-frames",
      "cases-5.0.json",
    ),
    { encoding: "utf8" },
  ),
) as {
  readonly mapping_version: number;
  readonly cases: readonly {
    readonly description: string;
    readonly expected: CurrentStates;
  }[];
};

/** The states of the first frame whose description starts with the text */
export const getGrpcFrameStates = (descriptionStart: string) => {
  const frameCase = GRPC_FRAME_FIXTURES.cases.find(({ description }) =>
    description.startsWith(descriptionStart),
  );
  if (!frameCase) throw new Error(`No gRPC frame case: ${descriptionStart}`);

  return frameCase.expected;
};

export const createCurrentStates = (
  prisma: PrismaClient,
  owner: TestCitizen,
  states: CurrentStates,
  receivedAt = new Date(),
) =>
  prisma.remoteControlProgramCurrentState.createMany({
    data: (Object.keys(states) as StateCapabilityId[]).flatMap(
      (capabilityId) => {
        const value = states[capabilityId];
        return value
          ? [
              {
                ownerId: owner.entity.id,
                connectorId: ConnectorId.Grpc,
                runtimeId: randomUUID(),
                connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
                mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
                gameEnvironment: "PTU",
                observedAt: receivedAt,
                receivedAt,
                capabilityId,
                capabilityVersion: CAPABILITY_CATALOG[capabilityId].version,
                value,
              },
            ]
          : [];
      },
    ),
  });
