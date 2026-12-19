import { AlertDialog } from "@/modules/common/components/AlertDialog";

interface Props {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

/** For a change in the editor only, without a request to the server */
export const ConfirmDialog = ({ onConfirm, ...dialogProps }: Props) => (
  <form
    onSubmit={(event) => {
      event.preventDefault();
      onConfirm();
    }}
  >
    <AlertDialog {...dialogProps} />
  </form>
);
