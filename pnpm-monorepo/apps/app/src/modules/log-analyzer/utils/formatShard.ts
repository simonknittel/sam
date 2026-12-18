/** The names start with `pub` on LIVE and with `ptu` on the PTU */
const shardRegex = /^(?:pub|ptu)_(?<region>[a-z0-9]+)_\w+_(?<number>\d+)$/m;

/**
 * The short name of a shard, for example `EU 100` for
 * `pub_euw1b_9873572_100`. Null when the name has an unknown form.
 */
export const formatShard = (shard: string) => {
  const match = shardRegex.exec(shard);
  if (!match?.groups) return null;

  let region = match.groups.region;
  if (region.startsWith("eu")) region = "EU";
  if (region.startsWith("us")) region = "USA";
  if (region.startsWith("ape")) region = "ASIA";
  if (region.startsWith("apse")) region = "AUS";

  const number = match.groups.number.replace(/^0+/, "");

  return `${region} ${number}`;
};
