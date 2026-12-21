"use client";

import Note from "@/modules/common/components/Note";
import { formatDate } from "@/modules/common/utils/formatDate";
import { ConsumerProblemNote } from "@/modules/remote-control-program/components/ConsumerProblemNote";
import { RelayFeedAvailability } from "@/modules/remote-control-program/consumer/LogEntriesFeedConsumer";
import { NO_RELAY_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import { useLogAnalyzerContext } from "./LogAnalyzerContext";

/**
 * Tells why entries of the relay can be missing: the own entries of the
 * other machines and the entries of the citizens who share with the user
 */
export const FeedNotes = () => {
  const { feed } = useLogAnalyzerContext();
  const { relayAvailability, problem, incompleteUntil } = feed;

  return (
    <>
      {relayAvailability === RelayFeedAvailability.NotConfigured && (
        <Note type="info" message={NO_RELAY_TEXT} />
      )}

      {problem && (
        <ConsumerProblemNote problem={problem} data="Einträge anderer" />
      )}

      {incompleteUntil && (
        <Note
          type="info"
          message={`In diesem Zeitraum gibt es mehr Einträge, als der Log Analyzer laden kann. Einträge bis ${formatDate(incompleteUntil)} können fehlen. Wähle einen kürzeren Zeitraum, um alle zu sehen.`}
        />
      )}
    </>
  );
};
