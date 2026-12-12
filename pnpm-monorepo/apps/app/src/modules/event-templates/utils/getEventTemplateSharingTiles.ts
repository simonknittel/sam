import { canChooseCitizens } from "@/modules/citizen/utils/canChooseCitizens";
import type { getEventTemplateById } from "../queries/getEventTemplateById";

type EventTemplateContext = NonNullable<
  Awaited<ReturnType<typeof getEventTemplateById>>
>;

/** The tab "Freigabe" shows when it has one of its tiles */
export const getEventTemplateSharingTiles = async ({
  template,
  permissions,
}: EventTemplateContext) => ({
  showsRoles: permissions.canChangeAccess,
  showsTransfer:
    template.deletedAt === null &&
    permissions.canTransferOwner &&
    (await canChooseCitizens()),
});
