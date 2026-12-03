import { DefaultLayout } from "@/modules/common/components/layouts/DefaultLayout";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    template: "%s - aUEC Wallet",
    default: "aUEC Wallet",
  },
};

export default function Layout({ children }: LayoutProps<"/app/auec-wallet">) {
  return (
    <DefaultLayout title="aUEC Wallet" slug="auec-wallet">
      <MaxWidthContent>{children}</MaxWidthContent>
    </DefaultLayout>
  );
}
