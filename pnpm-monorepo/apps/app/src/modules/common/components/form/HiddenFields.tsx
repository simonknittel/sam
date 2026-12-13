export interface HiddenField {
  readonly name: string;
  /** Without a value, the form does not send the field */
  readonly value: string | null | undefined;
}

interface Props {
  readonly fields: readonly HiddenField[];
}

export const HiddenFields = ({ fields }: Props) =>
  fields.map((field, index) =>
    field.value === null || field.value === undefined ? null : (
      <input
        // A name can repeat, for example for a list of values
        key={`${field.name}:${index}`}
        type="hidden"
        name={field.name}
        value={field.value}
      />
    ),
  );
