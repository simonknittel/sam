"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import Modal from "@/modules/common/components/Modal";
import Note from "@/modules/common/components/Note";
import { useId, useState, type ReactElement } from "react";
import { FaFileExport, FaFileImport } from "react-icons/fa";
import { importWikiPageContent } from "../actions/importWikiPageContent";

const MAX_IMPORT_FILE_BYTES = 2_000_000;

interface Props {
  readonly className?: string;
  readonly pageId: string;
  readonly title: string;
  readonly canImport: boolean;
}

/** For wiki admins (in a briefing: for the admins of the page) */
export const WikiPageExportImportButton = ({
  className,
  pageId,
  title,
  canImport,
}: Props) => {
  const trigger = (
    <Button2
      type="button"
      variant={Button2Variant.IconOnly}
      className={className}
      tooltip={canImport ? "Exportieren / Importieren" : "Exportieren"}
    >
      <FaFileExport />
    </Button2>
  );

  if (!canImport)
    return <ExportModal trigger={trigger} pageId={pageId} title={title} />;

  /** The action gets the content of the file, not the file */
  const importFile = async (formData: FormData): Promise<ActionResponse> => {
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("The form has no file");
    if (file.size > MAX_IMPORT_FILE_BYTES)
      return {
        error: "Die Datei ist zu groß (maximal 2 MB).",
        requestPayload: formData,
      };

    const importFormData = new FormData();
    importFormData.set("id", pageId);
    importFormData.set("content", await file.text());
    return importWikiPageContent(importFormData);
  };

  return (
    <DialogForm
      trigger={trigger}
      heading="Exportieren / Importieren"
      action={importFile}
      submitLabel="Importieren"
      submitIcon={<FaFileImport />}
    >
      <ExportSection pageId={pageId} title={title} />

      <hr className="my-4 border-white/5" />

      <ImportFields title={title} />
    </DialogForm>
  );
};

interface ExportModalProps {
  readonly trigger: ReactElement;
  readonly pageId: string;
  readonly title: string;
}

const ExportModal = ({ trigger, pageId, title }: ExportModalProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={() => setIsOpen(false)}
      trigger={trigger}
      onRequestOpen={() => setIsOpen(true)}
      className="w-120"
      heading={<h2>Exportieren</h2>}
    >
      <ExportSection pageId={pageId} title={title} />
    </Modal>
  );
};

interface ExportSectionProps {
  readonly pageId: string;
  readonly title: string;
}

const ExportSection = ({ pageId, title }: ExportSectionProps) => (
  <>
    <p>
      Exportiert den Inhalt der Seite &quot;{title}&quot; als Tiptap-JSON (z.B.
      zum Import in eine andere Seite).
    </p>

    <Button2
      as="a"
      href={`/api/wiki/${pageId}/export`}
      className="mt-4 ml-auto"
    >
      <FaFileExport />
      Exportieren
    </Button2>
  </>
);

interface ImportFieldsProps {
  readonly title: string;
}

const ImportFields = ({ title }: ImportFieldsProps) => {
  const fileInputId = useId();

  return (
    <>
      <p>
        Ersetzt den Inhalt der Seite &quot;{title}&quot; vollständig durch das
        hochgeladene Tiptap-JSON (z.B. aus dem JSON-Export einer anderen Seite).
      </p>

      <label className="mt-4 block text-white/90" htmlFor={fileInputId}>
        Datei
      </label>
      <input
        id={fileInputId}
        name="file"
        type="file"
        accept=".json,application/json"
        required
        className="mt-2 w-full rounded-secondary border border-neutral-800 bg-neutral-900 p-2 file:mr-2 file:cursor-pointer file:rounded-secondary file:border-0 file:bg-neutral-800 file:px-2 file:py-1 file:text-neutral-50"
      />

      <Note
        type="info"
        className="mt-4"
        message="Der aktuelle Stand wird vorher automatisch als Snapshot gesichert."
      />
    </>
  );
};
