import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import Note from "@/modules/common/components/Note";
import type { AppRouter } from "@/server/api/root";
import type { TRPCClientErrorLike } from "@trpc/client";

interface Props {
  readonly error: TRPCClientErrorLike<AppRouter>;
  /** The text of each error except FORBIDDEN */
  readonly fallbackText: string;
  readonly onRetry: () => void;
}

/**
 * The note of a failed read, with a retry. FORBIDDEN has a German text as its
 * message (see `toRemoteControlProgramTrpcError()`).
 */
export const QueryErrorNote = ({ error, fallbackText, onRetry }: Props) => (
  <Note
    type="error"
    message={
      <span className="flex flex-wrap items-center gap-2">
        {error.data?.code === "FORBIDDEN" ? error.message : fallbackText}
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
