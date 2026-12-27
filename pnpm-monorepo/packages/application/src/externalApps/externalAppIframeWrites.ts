import type { Prisma } from "@sam-monorepo/database/client";
import type { ApplicationContext } from "../context.js";
import { ValidationError } from "../errors.js";
import { ExternalAppErrorMessage } from "./externalAppErrors.js";
import type { ExternalAppIframeInput } from "./externalAppInputSchemas.js";
import type { ExternalAppRow } from "./externalAppRows.js";

/** A hostname with a dot at its end is the same host */
const toHostname = ({ hostname }: URL) => hostname.replace(/\.$/, "");

/** SAM in its own frame would also send the token of the user to itself */
const requireForeignUrls = (
  { urls }: Pick<ApplicationContext, "urls">,
  pages: NonNullable<ExternalAppIframeInput["pages"]>,
) => {
  const samHostname = toHostname(urls.baseUrl);
  if (pages.some(({ url }) => toHostname(new URL(url)) === samHostname))
    throw new ValidationError(ExternalAppErrorMessage.UrlOfSam);
};

const toTokenColumns = (token: ExternalAppIframeInput["token"]) =>
  token === undefined
    ? {}
    : {
        tokenAudience: token?.audience ?? null,
        tokenPermissionResources: [
          ...new Set(token?.permission_resources),
        ].toSorted(),
      };

/**
 * Turns the feature on or off, or changes it. A field that is not given
 * stays.
 *
 * @param input Null turns the feature off
 * @throws ValidationError when a URL is a URL of SAM, or when the feature
 * turns on without pages
 */
export const writeExternalAppIframeInTransaction = async (
  transaction: Prisma.TransactionClient,
  context: Pick<ApplicationContext, "urls">,
  externalAppId: string,
  previousIframe: ExternalAppRow["iframe"],
  input: ExternalAppIframeInput | null,
): Promise<void> => {
  if (input === null) {
    await transaction.externalAppIframe.deleteMany({
      where: { externalAppId },
    });
    return;
  }

  if (!previousIframe && !input.pages)
    throw new ValidationError(ExternalAppErrorMessage.PagesMissing);
  if (input.pages) requireForeignUrls(context, input.pages);

  const columns = {
    allow: input.allow,
    sandbox: input.sandbox,
    ...toTokenColumns(input.token),
  };
  const { id: iframeId } = await transaction.externalAppIframe.upsert({
    where: { externalAppId },
    create: { externalAppId, ...columns },
    update: columns,
    select: { id: true },
  });

  if (!input.pages) return;

  await transaction.externalAppIframePage.deleteMany({ where: { iframeId } });
  await transaction.externalAppIframePage.createMany({
    data: input.pages.map((page, position) => ({
      iframeId,
      position,
      slug: page.slug,
      title: page.title,
      url: page.url,
      isInCreateMenu: page.is_in_create_menu,
    })),
  });
};
