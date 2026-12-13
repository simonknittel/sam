import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";

/** While the browser loads the fields of a variant dialog */
export const VariantDialogLoading = () => (
  <div role="status" className="flex items-center justify-center p-8">
    <AsciiSpinner className="text-5xl text-neutral-500" />
    <span className="sr-only">Lädt …</span>
  </div>
);
