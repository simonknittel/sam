"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { FaFlag } from "react-icons/fa";
import { createWikiPageReport } from "../actions/createWikiPageReport";
import { WikiReportFields } from "./WikiReportFields";

interface Props {
  readonly className?: string;
  readonly pageId: string;
  readonly title: string;
}

export const ReportWikiPageButton = ({ className, pageId, title }: Props) => (
  <DialogForm
    trigger={
      <Button2
        type="button"
        variant={Button2Variant.IconOnly}
        className={className}
        tooltip="Seite melden"
      >
        <FaFlag />
      </Button2>
    }
    heading="Seite melden"
    action={createWikiPageReport}
    hiddenFields={[{ name: "pageId", value: pageId }]}
    submitLabel="Melden"
    submitIcon={<FaFlag />}
  >
    <WikiReportFields>
      Melde die Seite &quot;{title}&quot; den Wiki-Administratoren, z.B. wegen
      unangemessener oder veralteter Inhalte.
    </WikiReportFields>
  </DialogForm>
);
