const AGE_UNITS = [
  { seconds: 86_400, label: "Tag(en)" },
  { seconds: 3_600, label: "Stunde(n)" },
  { seconds: 60, label: "Minute(n)" },
  { seconds: 1, label: "Sekunde(n)" },
] as const;

/**
 * The time since `date` in its largest whole unit up to days, for example
 * "vor 5 Minute(n)". Unlike `format.relativeTime` of next-intl, the text
 * keeps its form while the number counts: no "jetzt" and no change between
 * singular and plural. A date in the future has the age 0.
 */
export const formatAge = (date: Date, now: Date) => {
  const ageSeconds = Math.max(
    0,
    Math.floor((now.getTime() - date.getTime()) / 1_000),
  );
  const unit =
    AGE_UNITS.find(({ seconds }) => ageSeconds >= seconds) ??
    AGE_UNITS[AGE_UNITS.length - 1];

  return `vor ${Math.floor(ageSeconds / unit.seconds)} ${unit.label}`;
};
