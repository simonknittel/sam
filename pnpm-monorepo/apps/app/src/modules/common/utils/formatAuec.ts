const auecNumberFormat = new Intl.NumberFormat("de-DE", {
  maximumFractionDigits: 0,
});

/** For example "1.250.000" for the value of a field that names the unit */
export const formatAuecNumber = (value: number | bigint) =>
  auecNumberFormat.format(value);

/** For example "1.250.000 aUEC" */
export const formatAuec = (value: number | bigint) =>
  `${formatAuecNumber(value)} aUEC`;
