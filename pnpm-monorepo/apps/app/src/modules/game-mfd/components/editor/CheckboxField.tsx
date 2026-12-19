import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { useId } from "react";

interface Props {
  readonly label: string;
  readonly hint?: string;
  readonly isChecked: boolean;
  readonly onChange: (isChecked: boolean) => void;
}

export const CheckboxField = ({ label, hint, isChecked, onChange }: Props) => {
  const id = useId();

  return (
    <div className="flex items-center gap-2">
      <YesNoCheckbox
        id={id}
        hideLabel
        checked={isChecked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <label htmlFor={id} className="cursor-pointer">
        {label}
        {hint && <span className="block text-xs text-white/40">{hint}</span>}
      </label>
    </div>
  );
};
