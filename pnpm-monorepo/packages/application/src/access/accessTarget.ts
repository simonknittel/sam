import type { Prisma } from "@sam-monorepo/database/client";
import type {
  AccessGrant,
  AccessItemKind,
  AccessItemKindConfiguration,
} from "@sam-monorepo/domain";
import type { Notification } from "../context.js";

/**
 * The kinds of the generic use cases that change the access. The wiki and
 * the briefing pages have their own dialogs: they change the settings, the
 * grants and the owner of a page together.
 */
export type AccessTargetKind =
  | AccessItemKind.EventTemplate
  | AccessItemKind.Event
  | AccessItemKind.Task
  | AccessItemKind.GameMfdDashboard
  | AccessItemKind.ExternalApp;

export interface AccessTargetItem {
  readonly kind: AccessTargetKind;
  readonly id: string;
}

/** The grants and the owner of an item, read in the write transaction */
export interface CurrentAccess {
  /** Without the owner grant */
  readonly grants: readonly AccessGrant[];
  /** The citizen of the owner grant. Null: no owner. */
  readonly ownerId: string | null;
}

/**
 * One item of a kind for the generic use cases that change the access: what
 * the actor may do on it, and the rules and writes of the kind. The loader
 * of each kind checks that the actor may see the item (else a
 * `NotFoundError`). The grants and the owner are the values of the load: the
 * writes lock the item and read them again (see `lockAccessItem()`).
 */
export interface AccessTarget {
  readonly item: AccessTargetItem;
  readonly configuration: AccessItemKindConfiguration;
  readonly grants: readonly AccessGrant[];
  /** Null: no owner (only the override and the grants apply) */
  readonly ownerId: string | null;
  readonly canChangeAccess: boolean;
  readonly canTransferOwner: boolean;
  /** The event of the item, for the system log */
  readonly auditScope: { readonly eventId?: string };
  /** For a write that finds the item deleted */
  readonly notFoundMessage: string;
  /** The rules of the kind beyond `requireValidAccessGrants()` */
  readonly validateGrants: (grants: readonly AccessGrant[]) => Promise<void>;
  /**
   * Writes the grants and the update columns of the item on the transaction
   * that locked it
   *
   * @returns The notifications to trigger after the commit
   */
  readonly writeGrants: (
    transaction: Prisma.TransactionClient,
    previousGrants: readonly AccessGrant[],
    grants: readonly AccessGrant[],
  ) => Promise<Notification[]>;
  readonly validateOwner: (ownerId: string) => Promise<void>;
  /**
   * Writes the update columns of the item on the transaction of the
   * transfer, after the write of the owner grant (see
   * `writeAccessOwnerInTransaction()`). An error reverts the transfer.
   */
  readonly writeOwner: (
    transaction: Prisma.TransactionClient,
    ownerId: string,
  ) => Promise<void>;
}
