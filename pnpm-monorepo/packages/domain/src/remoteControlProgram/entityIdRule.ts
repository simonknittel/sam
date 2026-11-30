/**
 * The rule of the entity ids of the game (decision 40 of
 * `docs/remote-control-program/README.md`): one or more entity ids at the end
 * of a name, for example `AEGS_Tiburon_942389233209`. The entity ids of the
 * recordings have 12 digits. A short number at the end can be a part of a
 * name (for example an index `_01` or a year), thus the rule needs 6 digits
 * or more. The match contains all entity ids at the end, thus the name
 * without the match has no entity id at its end.
 *
 * The rule applies to the seat name of `player_vitals` and to the class name
 * of the vehicle of `ship_status`. The gRPC connector removes the match
 * before the upload. The relay ignores a value in which one of these names
 * has a match.
 *
 * One definition for JavaScript and Rust (the `regex` crate). Thus the
 * expression has only ASCII classes (`\d` of the `regex` crate also matches
 * other digits) and no flag: `$` is the end of the full name. The export of
 * the shared definitions contains the rule for the desktop companion. The
 * cases of `remote-control-program-fixtures/entity-id-rule/` show the
 * decisions.
 */
export const TRAILING_ENTITY_ID_PATTERN = /(?:_[0-9]{6,})+$/;

export const hasTrailingEntityId = (name: string) =>
  TRAILING_ENTITY_ID_PATTERN.test(name);
