import { useId } from "react";

interface Props {
  readonly defaultValue?: string;
}

export const SettingsRecordNameInput = ({ defaultValue }: Props) => {
  const inputId = useId();

  return (
    <>
      <label className="block" htmlFor={inputId}>
        Name
      </label>

      <input
        className="mt-2 w-full rounded-secondary bg-neutral-900 p-2"
        id={inputId}
        name="name"
        defaultValue={defaultValue}
        required
        autoFocus
      />
    </>
  );
};
