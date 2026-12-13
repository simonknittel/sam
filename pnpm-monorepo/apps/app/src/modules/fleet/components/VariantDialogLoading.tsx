import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";

/** While the browser loads the fields of a variant dialog */
export const VariantDialogLoading = () => (
  <div className="flex items-center justify-center p-8">
    <AsciiSpinner className="text-5xl text-neutral-500" />
  </div>
);
