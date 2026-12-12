import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { IframeLayout } from "@/modules/common/components/layouts/IframeLayout";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { getDocuments } from "@/modules/documents/utils/queries/getDocuments";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/documents/[...slug]">) => {
    const { slug } = await props.params;

    const categories = await getDocuments();

    const document = categories
      .flatMap((category) => category.documents)
      .find((document) => document.slug === slug[0]);

    if (!document) notFound();

    return {
      title: document.name,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/documents/[...slug]">) {
  await authorizeAppPage(AppId.Documents, "/app/documents/[...slug]");

  const { slug } = await params;

  const categories = await getDocuments();

  const document = categories
    .flatMap((category) => category.documents)
    .find((document) => document.slug === slug[0]);

  if (!document) notFound();

  return (
    <IframeLayout
      src={document.href}
      title={document.name}
      iframeProps={{
        sandbox: "allow-scripts allow-same-origin allow-forms allow-downloads",
      }}
    />
  );
}
