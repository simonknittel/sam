"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import {
  Button2,
  Button2ColorSchema,
  Button2Variant,
} from "@/modules/common/components/Button2";
import { ConfirmActionButton } from "@/modules/common/components/ConfirmActionButton";
import { formatDate } from "@/modules/common/utils/formatDate";
import { formatUserAgent } from "@/modules/common/utils/formatUserAgent";
import type { DesktopCompanionSignIn } from "@sam-monorepo/api-contract";
import clsx from "clsx";
import { FaRightFromBracket } from "react-icons/fa6";
import { revokeDesktopCompanionSignIn } from "../../actions/revokeDesktopCompanionSignIn";
import { hasOutdatedActiveConnector } from "../../utils/outdatedConnectors";
import { useSharingPopoverAction } from "./useSharingPopoverQuery";

interface Props {
  readonly signIn: DesktopCompanionSignIn;
}

/**
 * One sign-in of the desktop companion, with its online state. The browser
 * of the consent tells the device, for example "Chrome 141 · Windows 10".
 */
export const DesktopCompanionSignInListItem = ({ signIn }: Props) => {
  const device =
    formatUserAgent(signIn.userAgent) ??
    signIn.userAgent ??
    "Unbekanntes Gerät";
  const isOnline = signIn.onlineRuntimes.length > 0;
  const isOutdated = signIn.onlineRuntimes.some(
    ({ announcement }) =>
      announcement !== null && hasOutdatedActiveConnector(announcement),
  );

  return (
    <li className="flex items-start gap-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
        <span className="truncate" title={signIn.userAgent ?? undefined}>
          {device}
        </span>

        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-500">
          <span
            aria-hidden
            className={clsx("size-2 flex-none rounded-full", {
              "bg-green-500": isOnline,
              "bg-neutral-600": !isOnline,
            })}
          />
          {isOnline ? "Online" : "Offline"} · Angemeldet am{" "}
          {formatDate(signIn.createdAt)}
        </p>

        {isOutdated && (
          <p className="text-xs text-amber-400">
            Bitte aktualisiere den Desktop Companion. Sonst kommen nicht alle
            Daten in SAM an.
          </p>
        )}
      </div>

      <SignOutButton signIn={signIn} device={device} />
    </li>
  );
};

interface SignOutButtonProps {
  readonly signIn: DesktopCompanionSignIn;
  readonly device: string;
}

const SignOutButton = ({ signIn, device }: SignOutButtonProps) => {
  const revoke = useSharingPopoverAction(revokeDesktopCompanionSignIn);

  return (
    <ConfirmActionButton
      className="flex-none"
      action={revoke}
      hiddenFields={[{ name: "grant_id", value: signIn.id }]}
      title="Desktop Companion abmelden?"
      description={`Der Desktop Companion auf „${device}“ geht in etwa zwei Minuten offline. Danach musst du dich im SAM Desktop Companion neu anmelden.`}
      confirmLabel="Abmelden"
      trigger={(isPending) => (
        <Button2
          type="submit"
          variant={Button2Variant.Secondary}
          colorSchema={Button2ColorSchema.InteractionMuted}
          disabled={isPending}
        >
          {isPending ? <AsciiSpinner /> : <FaRightFromBracket />}
          Abmelden
        </Button2>
      )}
    />
  );
};
