import type { Prisma } from "@sam-monorepo/database/client";
import type {
  AccessGrant,
  AccessItemKind,
  AccessItemKindConfiguration,
} from "@sam-monorepo/domain";

/**
 * The kinds of the generic use cases that change the access. The wiki and
 * the briefing pages have their own dialogs: they change the settings, the
 * grants and the owner of a page together.
 */
export type AccessTargetKind =
  AccessItemKind.EventTemplate | AccessItemKind.Event | AccessItemKind.Task;

export interface AccessTargetItem {
  readonly kind: AccessTargetKind;
  readonly id: string;
}

/**
 * One item of a kind for the generic use cases that change the access: what
 * the actor may do on it, its grants and owner, and the rules and writes of
 * the kind. The loader of each kind checks that the actor may see the item
 * (else a `NotFoundError`).
 */
export interface AccessTarget {
  readonly configuration: AccessItemKindConfiguration;
  readonly grants: readonly AccessGrant[];
  /** Null: no owner (only the override and the grants apply) */
  readonly ownerId: string | null;
  readonly canChangeAccess: boolean;
  readonly canTransferOwner: boolean;
  /** The event of the item, for the system log */
  readonly auditScope: { readonly eventId?: string };
  /** The rules of the kind beyond `findAccessGrantsProblem()` */
  readonly validateGrants: (grants: readonly AccessGrant[]) => Promise<void>;
  /** Writes the grants, the old storage and the update columns of the item */
  readonly writeGrants: (grants: readonly AccessGrant[]) => Promise<void>;
  readonly validateOwner: (ownerId: string) => Promise<void>;
  /**
   * Writes the owner and the old storage on the transaction of the transfer,
   * after the transfer removed the Manage grant of the new owner
   */
  readonly writeOwner: (
    transaction: Prisma.TransactionClient,
    ownerId: string,
  ) => Promise<void>;
}
