import { IframeLayout } from "@/modules/common/components/layouts/IframeLayout";
import { resolveEmbedUrl } from "@/modules/embed-authentication/utils/resolveEmbedUrl";
import type { ExternalAppIframe } from "@sam-monorepo/application";
import type { Session } from "next-auth";

interface Props {
  readonly title: string;
  readonly url: string;
  readonly iframe: ExternalAppIframe;
  readonly session: Session;
}

export const ExternalAppFrame = async ({
  title,
  url,
  iframe,
  session,
}: Props) => (
  <IframeLayout
    title={title}
    src={await resolveEmbedUrl(url, session, iframe.token ?? undefined)}
    iframeProps={{
      allow: iframe.allow ?? undefined,
      sandbox: iframe.sandbox ?? undefined,
    }}
  />
);
