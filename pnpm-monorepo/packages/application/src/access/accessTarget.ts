import type { Prisma } from "@sam-monorepo/database/client";
import type {
  AccessGrant,
  AccessItemKindConfiguration,
} from "@sam-monorepo/domain";

/**
 * One item of a kind for the generic use cases that change the access: what
 * the actor may do on it, its grants and owner, and the rules and writes of
 * the kind. The loader of each kind checks that the actor may see the item
 * (else a `NotFoundError`).
 */
export interface AccessTarget {
  readonly configuration: AccessItemKindConfiguration;
  readonly grants: readonly AccessGrant[];
  /** False for the briefing pages: the managers of the event manage them */
  readonly hasOwner: boolean;
  /** Null: no owner (only the override and the grants apply) */
  readonly ownerId: string | null;
  readonly canChangeAccess: boolean;
  readonly canTransferOwner: boolean;
  /** The event of a briefing page, for the system log */
  readonly auditScope: { readonly eventId?: string };
  /**
   * The positions that a position grant can name: the lineup of the event or
   * of the template of a briefing page. Empty for the other kinds.
   */
  readonly positionIds: ReadonlySet<string>;
  /**
   * The rules of the kind beyond `findAccessGrantsProblem()` and the checks of
   * the grantees, for example the page tree of the wiki
   */
  readonly validateGrants: (grants: readonly AccessGrant[]) => Promise<void>;
  /** Writes the grants, the old storage and the update columns of the item */
  readonly writeGrants: (grants: readonly AccessGrant[]) => Promise<void>;
  /** For example: the owner of a wiki page must read the parent page */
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
