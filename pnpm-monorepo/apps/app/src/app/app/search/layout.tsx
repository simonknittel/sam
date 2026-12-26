import { DefaultLayout } from "@/modules/common/components/layouts/DefaultLayout";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Suche",
};

export default function Layout({ children }: LayoutProps<"/app/search">) {
  return (
    <DefaultLayout title="Suche" href="/app/search">
      <MaxWidthContent>{children}</MaxWidthContent>
    </DefaultLayout>
  );
}
