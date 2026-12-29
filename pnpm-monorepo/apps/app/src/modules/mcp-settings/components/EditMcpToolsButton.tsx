"use client";

import Button from "@/modules/common/components/Button";
import Modal from "@/modules/common/components/Modal";
import type { McpToolGroup } from "@sam-monorepo/api-contract";
import { useState } from "react";
import { FaTools } from "react-icons/fa";
import { McpToolList } from "./McpToolList";

interface Props {
  readonly className?: string;
  readonly grantId: string;
  readonly displayName: string;
  readonly clientHost: string;
  /**
   * The rows share one object for each admin mode, thus the page sends each
   * list once.
   */
  readonly toolGroups: readonly McpToolGroup[];
  readonly disabledToolNames: readonly string[];
  readonly disabledToolGroups: readonly string[];
}

export const EditMcpToolsButton = ({
  className,
  grantId,
  displayName,
  clientHost,
  toolGroups,
  disabledToolNames,
  disabledToolGroups,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        className={className}
        type="button"
        variant="tertiary"
        onClick={() => setIsOpen(true)}
        aria-label={`Tools von ${displayName} bearbeiten`}
      >
        <FaTools /> Tools bearbeiten
      </Button>

      <Modal
        isOpen={isOpen}
        onRequestClose={() => setIsOpen(false)}
        className="w-200"
        heading={<h2>Tools bearbeiten</h2>}
      >
        <p className="mb-4 text-sm text-neutral-500">
          Jede Änderung gilt sofort für{" "}
          <span className="font-bold wrap-break-word text-neutral-50">
            {displayName}
          </span>{" "}
          <span className="break-all">({clientHost})</span>.
        </p>

        <McpToolList
          grantId={grantId}
          toolGroups={toolGroups}
          disabledToolNames={disabledToolNames}
          disabledToolGroups={disabledToolGroups}
        />
      </Modal>
    </>
  );
};
