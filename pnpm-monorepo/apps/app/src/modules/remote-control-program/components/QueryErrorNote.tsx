import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import Note from "@/modules/common/components/Note";
import type { AppRouter } from "@/server/api/root";
import type { TRPCClientErrorLike } from "@trpc/client";
import { SESSION_EXPIRED_TEXT } from "../utils/remoteControlProgramTexts";

interface Props {
  readonly error: TRPCClientErrorLike<AppRouter>;
  /** The text of each error except FORBIDDEN and UNAUTHORIZED */
  readonly fallbackText: string;
  readonly onRetry: () => void;
}

/**
 * The note of a failed read of the Remote Control Program, with a retry.
 * FORBIDDEN has a German text as its message (see
 * `toRemoteControlProgramTrpcError()`). After the end of the session, a retry
 * cannot succeed.
 */
export const QueryErrorNote = ({ error, fallbackText, onRetry }: Props) => {
  const code = error.data?.code;
  if (code === "UNAUTHORIZED")
    return <Note type="error" message={SESSION_EXPIRED_TEXT} />;

  return (
    <Note
      type="error"
      message={
        <span className="flex flex-wrap items-center gap-2">
          {code === "FORBIDDEN" ? error.message : fallbackText}
          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={onRetry}
          >
            Erneut versuchen
          </Button2>
        </span>
      }
    />
  );
};
