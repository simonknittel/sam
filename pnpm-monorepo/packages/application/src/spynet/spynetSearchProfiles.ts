import { SearchContentType } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";

export interface CitizenSearchHit {
  readonly type: SearchContentType.Citizen;
  readonly id: string;
  readonly handle: string | null;
  readonly community_moniker: string | null;
  readonly citizen_record: string | null;
  readonly spectrum_id: string | null;
}

export interface OrganizationSearchHit {
  readonly type: SearchContentType.Organization;
  readonly id: string;
  readonly name: string;
  readonly spectrum_id: string;
}

/** The names and the ids of a citizen or of an organization */
export type SpynetSearchProfile = CitizenSearchHit | OrganizationSearchHit;

const getIdsOfType = (
  hits: readonly { readonly type: SearchContentType; readonly id: string }[],
  type: SearchContentType,
) => hits.filter((hit) => hit.type === type).map((hit) => hit.id);

/** The profiles of the hits that are citizens or organizations, by their id */
export const loadSpynetSearchProfiles = async (
  { prisma }: Pick<ApplicationContext, "prisma">,
  hits: readonly { readonly type: SearchContentType; readonly id: string }[],
): Promise<ReadonlyMap<string, SpynetSearchProfile>> => {
  const citizenIds = getIdsOfType(hits, SearchContentType.Citizen);
  const organizationIds = getIdsOfType(hits, SearchContentType.Organization);

  const [citizens, organizations] = await Promise.all([
    citizenIds.length > 0
      ? prisma.citizen.findMany({
          where: { id: { in: citizenIds } },
          select: {
            id: true,
            handle: true,
            communityMoniker: true,
            citizenRecord: true,
            spectrumId: true,
          },
        })
      : [],
    organizationIds.length > 0
      ? prisma.organization.findMany({
          where: { id: { in: organizationIds } },
          select: { id: true, name: true, spectrumId: true },
        })
      : [],
  ]);

  return new Map<string, SpynetSearchProfile>([
    ...citizens.map(
      (citizen) =>
        [
          citizen.id,
          {
            type: SearchContentType.Citizen,
            id: citizen.id,
            handle: citizen.handle,
            community_moniker: citizen.communityMoniker,
            citizen_record: citizen.citizenRecord,
            spectrum_id: citizen.spectrumId,
          },
        ] as const,
    ),
    ...organizations.map(
      (organization) =>
        [
          organization.id,
          {
            type: SearchContentType.Organization,
            id: organization.id,
            name: organization.name,
            spectrum_id: organization.spectrumId,
          },
        ] as const,
    ),
  ]);
};
