interface Props {
  readonly message: string | null;
}

/** The problem of a field of the form for a new grant */
export const FieldError = ({ message }: Props) => {
  if (!message) return null;

  return (
    <p role="alert" className="mt-1 text-sm text-brand-red-300">
      {message}
    </p>
  );
};
