import { REMOTE_CONTROL_PROGRAM_ERROR_TEXTS } from "@/modules/remote-control-program/utils/remoteControlProgramErrorTexts";
import { ForbiddenError } from "@sam-monorepo/application";
import { TRPCError } from "@trpc/server";
import { toTrpcError } from "../../trpc";

/**
 * Like `toTrpcError()`, but FORBIDDEN has a German text as its message, which
 * a control UI shows as it is
 */
export const toRemoteControlProgramTrpcError = (
  error: unknown,
  message: string,
): TRPCError => {
  if (error instanceof ForbiddenError)
    return new TRPCError({
      code: "FORBIDDEN",
      message:
        REMOTE_CONTROL_PROGRAM_ERROR_TEXTS[error.message] ??
        "Du kannst das Remote Control Program nicht nutzen.",
    });

  return toTrpcError(error, message);
};
