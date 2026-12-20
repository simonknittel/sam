import {
  AcknowledgementResult,
  BinaryUpMessageType,
  createUpMessage,
  DownMessageType,
  RELAY_PROTOCOL_VERSION,
  RuntimeKind,
  UpMessageType,
  type AnnounceContent,
} from "@sam-monorepo/domain";
import { expect } from "vitest";
import {
  createGrpcFrameBlock,
  createGrpcLiveFrames,
} from "../../../packages/application/test/remoteControlProgram.js";
import type { createOwner } from "./database.js";
import type { TestRelay } from "./relayHarness.js";
import type { TestRuntimeClient } from "./runtimeClient.js";

export const RUNTIME_ID = "0b6f1d3e-2a4c-4e8f-9a1b-3c5d7e9f1a2b";

/** The time between two frames of the tests */
const FRAME_INTERVAL_MILLISECONDS = 33;

/** Opens a connection of a desktop companion, and waits for the `welcome` */
export const connectDesktopCompanion = async (
  { openClient, signInDesktopCompanion }: TestRelay,
  owner: Awaited<ReturnType<typeof createOwner>>,
  runtimeId = RUNTIME_ID,
  protocolVersion = RELAY_PROTOCOL_VERSION,
) => {
  const { issueToken } = await signInDesktopCompanion(owner);
  const client = await openClient();
  client.sendHello(await issueToken(runtimeId), runtimeId, {
    runtimeKind: RuntimeKind.desktop_companion,
    protocolVersion,
  });
  await client.waitForMessage(DownMessageType.Welcome);
  return client;
};

export const announce = async (
  client: TestRuntimeClient,
  content: AnnounceContent,
) => {
  const acknowledgement = await client.request(
    createUpMessage(UpMessageType.Announce, content),
  );
  expect(acknowledgement.result).toBe(AcknowledgementResult.Accepted);
};

/** A block with one frame of the shared test data */
export const createBlock = (
  frame: string,
  firstSequence: number,
  ageMilliseconds = 0,
) => {
  const sentAt = new Date();
  return createGrpcFrameBlock(
    [
      {
        bytes: frame,
        observedAt: new Date(sentAt.getTime() - ageMilliseconds),
      },
    ],
    { sentAt, firstSequence },
  );
};

/** Sends a binary `grpc_frame_block` message and waits for its `ack` */
export const uploadGrpcFrameBlock = async (
  client: TestRuntimeClient,
  ...options: Parameters<typeof createBlock>
) => {
  const { content, frames } = createBlock(...options);
  const id = crypto.randomUUID();
  client.sendBinary(
    {
      type: BinaryUpMessageType.GrpcFrameBlock,
      id,
      protocol_version: RELAY_PROTOCOL_VERSION,
      content,
    },
    frames,
  );
  return (await client.waitForAcknowledgement({ id })).content;
};

/** Sends a `grpc_live_frames` message. The last frame is the newest. */
export const sendLiveFrames = (
  client: TestRuntimeClient,
  ...liveFrames: readonly string[]
) => {
  const sentAt = new Date();
  const { content, frames } = createGrpcLiveFrames(
    liveFrames.map((bytes, index) => ({
      bytes,
      observedAt: new Date(
        sentAt.getTime() -
          (liveFrames.length - 1 - index) * FRAME_INTERVAL_MILLISECONDS,
      ),
    })),
    { sentAt },
  );
  client.sendBinary(
    { type: BinaryUpMessageType.GrpcLiveFrames, content },
    frames,
  );
};
