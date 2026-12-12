"use client";

import {
  Collapsible,
  type CollapsibleHandle,
} from "@/modules/common/components/Collapsible";
import Note from "@/modules/common/components/Note";
import {
  BrowserRuntimeErrorCode,
  ChannelStatus,
} from "@sam-monorepo/remote-control-program-runtime";
import type { Ref } from "react";
import type { BrowserRuntimeHandle } from "../../runtime/types";
import { BROWSER_RUNTIME_ERROR_TEXTS } from "./browserRuntimeTexts";
import { OlderEntriesUploadForm } from "./OlderEntriesUploadForm";

interface Props {
  readonly runtime: BrowserRuntimeHandle;
}

interface OlderEntriesUploadProps extends Props {
  readonly ref?: Ref<CollapsibleHandle>;
}

/**
 * The upload of the entries of a date range that did not go up automatically
 * (decision 27)
 */
export const OlderEntriesUpload = ({
  ref,
  runtime,
}: OlderEntriesUploadProps) => {
  return (
    <Collapsible ref={ref} heading="Ältere Game Logs hochladen">
      <UploadContent runtime={runtime} />
    </Collapsible>
  );
};

const UploadContent = ({ runtime }: Props) => {
  const { state } = runtime;

  if (!state.isRunning)
    return (
      <Note
        type="info"
        message={
          BROWSER_RUNTIME_ERROR_TEXTS[BrowserRuntimeErrorCode.NotRunning]
        }
      />
    );

  // The runtime refuses the request after the end of the channel: no relay, or a refused token
  if (state.channel.status === ChannelStatus.Ended)
    return (
      <Note
        type="error"
        message={
          BROWSER_RUNTIME_ERROR_TEXTS[BrowserRuntimeErrorCode.RelayNotAvailable]
        }
      />
    );

  return <OlderEntriesUploadForm runtime={runtime} />;
};
