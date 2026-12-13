"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { FaFlag } from "react-icons/fa";
import { createWikiPageReport } from "../actions/createWikiPageReport";
import { WikiReportFields } from "./WikiReportFields";

interface Props {
  readonly className?: string;
  readonly pageId: string;
  readonly uploadId: string;
  readonly fileName: string;
}

export const ReportWikiAttachmentButton = ({
  className,
  pageId,
  uploadId,
  fileName,
}: Props) => (
  <DialogForm
    trigger={
      <Button2
        type="button"
        variant={Button2Variant.IconOnly}
        className={className}
        tooltip="Dateianhang melden"
      >
        <FaFlag />
      </Button2>
    }
    heading="Dateianhang melden"
    action={createWikiPageReport}
    hiddenFields={[
      { name: "pageId", value: pageId },
      { name: "uploadId", value: uploadId },
    ]}
    submitLabel="Melden"
    submitIcon={<FaFlag />}
  >
    <WikiReportFields>
      Melde den Dateianhang &quot;{fileName}&quot; den Wiki-Administratoren,
      z.B. wegen unangemessener oder veralteter Inhalte.
    </WikiReportFields>
  </DialogForm>
);
