import { Textarea } from "@/modules/common/components/form/Textarea";
import Note from "@/modules/common/components/Note";
import { WIKI_REPORT_TEXT_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import type { ReactNode } from "react";

interface Props {
  /** The text that names the reported item */
  readonly children: ReactNode;
}

export const WikiReportFields = ({ children }: Props) => (
  <>
    <p>{children}</p>

    <Textarea
      name="message"
      label="Grund"
      required
      maxLength={WIKI_REPORT_TEXT_MAXIMUM_LENGTH}
      className="mt-4"
      autoFocus
    />

    <Note
      type="info"
      className="mt-4"
      message="Die Meldung ist nicht anonym — Wiki-Administratoren sehen, wer sie erstellt hat."
    />
  </>
);
