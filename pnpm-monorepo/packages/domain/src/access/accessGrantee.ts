/**
 * Who a grant names. The values are the values of the database.
 *
 * The event groups are relative to the item: on an event they mean this
 * event, on a briefing page the event that contains the page. On a briefing
 * page of an event template they are stored and take effect when the
 * template becomes an event.
 */
export enum AccessGranteeKind {
  Citizen = "citizen",
  Role = "role",
  /**
   * Everyone who can use the area of the item (for example `event;read` for
   * events). The callers check that permission.
   */
  Everyone = "everyone",
  /** Everyone who may see the event */
  EventViewers = "event_viewers",
  /** The active participants of the event */
  EventParticipants = "event_participants",
  /** The owner and the managers of the event */
  EventManagers = "event_managers",
  /** The citizens assigned to a lineup position or to one of its sub-positions */
  Position = "position",
}

export type AccessGrantee =
  | { readonly kind: AccessGranteeKind.Citizen; readonly citizenId: string }
  | { readonly kind: AccessGranteeKind.Role; readonly roleId: string }
  | { readonly kind: AccessGranteeKind.Everyone }
  | { readonly kind: AccessGranteeKind.EventViewers }
  | { readonly kind: AccessGranteeKind.EventParticipants }
  | { readonly kind: AccessGranteeKind.EventManagers }
  | {
      readonly kind: AccessGranteeKind.Position;
      /**
       * Null after the position was deleted: the grant then names nobody, thus
       * only the managers keep access (fail closed)
       */
      readonly positionId: string | null;
    };

export const isEventRelativeGranteeKind = (kind: AccessGranteeKind) => {
  switch (kind) {
    case AccessGranteeKind.Citizen:
    case AccessGranteeKind.Role:
    case AccessGranteeKind.Everyone:
      return false;

    case AccessGranteeKind.EventViewers:
    case AccessGranteeKind.EventParticipants:
    case AccessGranteeKind.EventManagers:
    case AccessGranteeKind.Position:
      return true;

    default:
      throw new Error(`Unknown grantee kind: ${kind satisfies never}`);
  }
};

/** Equal keys mean the same grantee */
export const getAccessGranteeKey = (grantee: AccessGrantee): string => {
  switch (grantee.kind) {
    case AccessGranteeKind.Citizen:
      return `${grantee.kind}:${grantee.citizenId}`;

    case AccessGranteeKind.Role:
      return `${grantee.kind}:${grantee.roleId}`;

    case AccessGranteeKind.Position:
      return `${grantee.kind}:${grantee.positionId ?? ""}`;

    case AccessGranteeKind.Everyone:
    case AccessGranteeKind.EventViewers:
    case AccessGranteeKind.EventParticipants:
    case AccessGranteeKind.EventManagers:
      return grantee.kind;

    default:
      throw new Error(
        `Unknown grantee: ${JSON.stringify(grantee satisfies never)}`,
      );
  }
};
