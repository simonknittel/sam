"use client";

import { MarkAsReadOnMount } from "@/modules/read-markers/components/MarkAsReadOnMount";
import { ReadMarkerSubject } from "@sam-monorepo/domain";
import { useEffect } from "react";

interface Props {
  readonly entryKey: string;
}

/**
 * For the link of a notification: shows the entry and marks it as read. A
 * visit of the changelog page alone marks nothing as read.
 */
export const OpenedEntry = ({ entryKey }: Props) => {
  /**
   * After a full page load, for example from a web push, the browser does not
   * scroll to the hash: React inserts the streamed page after the browser
   * looked for the element
   */
  useEffect(() => {
    document.getElementById(entryKey)?.scrollIntoView();
  }, [entryKey]);

  return (
    <MarkAsReadOnMount
      subject={ReadMarkerSubject.ChangelogEntry}
      subjectId={entryKey}
    />
  );
};
