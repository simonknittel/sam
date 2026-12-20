import type { GrantValidityPreset } from "@sam-monorepo/domain";

/**
 * The fields of the form for a new or changed grant. The form in the browser
 * writes them, and `parseShareGrantFormData()` maps them to the input of the
 * use cases.
 */
export enum ShareGrantFormField {
  /** Only for the change of a grant */
  GrantId = "grant_id",
  /** A `GrantOperation`: the kind of the grant */
  Operation = "operation",
  GranteeKind = "grantee_kind",
  CitizenId = "citizen_id",
  RoleIds = "role_ids",
  EventId = "event_id",
  CapabilityIds = "capability_ids",
  /** The game actions of a grant for actions, one value for each action */
  ActionNames = "action_names",
  /** A `ShareGrantValidityChoice`. Only for a live grant. */
  Validity = "validity",
  /** A wall time in the time zone of the organization */
  StartsAt = "starts_at",
  /** A wall time in the time zone of the organization. Empty: no end. */
  EndsAt = "ends_at",
}

/** The value of `ShareGrantFormField.Validity` in addition to the presets */
export enum ValidityChoice {
  /** A start and an end of the owner */
  Custom = "custom",
  /** Only for the change of a grant: its start and its end stay */
  Unchanged = "unchanged",
}

/** A value of `ShareGrantFormField.Validity` */
export type ShareGrantValidityChoice =
  GrantValidityPreset | ValidityChoice;
