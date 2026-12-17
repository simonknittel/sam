import { env } from "@/env";
import { SelectEscapeGuard } from "@/modules/common/components/SelectEscapeGuard";
import ToasterContainer from "@/modules/common/components/ToasterContainer";
import { TooltipProvider } from "@/modules/common/components/Tooltip";
import { BROWSER_SETTINGS_ATTRIBUTE } from "@/modules/common/utils/browserSettings";
import { getBrowserSettings } from "@/modules/common/utils/getBrowserSettings";
import clsx from "clsx";
import { type Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Roboto_Mono } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import "../styles/globals.css";

const robotMono = Roboto_Mono({
  subsets: ["latin"],
  variable: "--font-roboto-mono",
});

/** Not a constant, because a build without settings also loads this module */
export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(env.APP_BASE_URL),
  title: {
    default: "SAM - Sinister Incorporated",
    template: "%s | SAM - Sinister Incorporated",
  },
});

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      className="scheme-dark"
      // More than the height of the bars of the shell (112 pixels, `lg:pt-28` in
      // `app/app/layout.tsx`), so that they do not cover the target of an anchor
      style={{ scrollPaddingTop: "122px" }}
      {...{
        [BROWSER_SETTINGS_ATTRIBUTE]: JSON.stringify(getBrowserSettings()),
      }}
    >
      <body
        className={clsx("bg-neutral-800 text-text-primary", robotMono.variable)}
      >
        <TooltipProvider>{children}</TooltipProvider>
        <NextTopLoader color="#c22424" showSpinner={false} />
        <ToasterContainer />
        <SelectEscapeGuard />
      </body>
    </html>
  );
}
