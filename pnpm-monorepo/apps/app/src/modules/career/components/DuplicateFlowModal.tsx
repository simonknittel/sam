"use client";

import Modal from "@/modules/common/components/Modal";
import { CreateFlowForm, type DuplicationSource } from "./CreateFlowForm";

interface Props {
  readonly onRequestClose: () => void;
  readonly source: DuplicationSource;
}

export const DuplicateFlowModal = ({ onRequestClose, source }: Props) => {
  return (
    <Modal
      isOpen={true}
      onRequestClose={onRequestClose}
      className="w-120"
      heading={<h2>Karrierebaum duplizieren</h2>}
    >
      <CreateFlowForm onSuccess={onRequestClose} source={source} />
    </Modal>
  );
};

export type { DuplicationSource };
