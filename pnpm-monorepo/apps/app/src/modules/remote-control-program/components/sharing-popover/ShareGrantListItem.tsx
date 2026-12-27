"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import {
  Button2,
  Button2ColorSchema,
  Button2Variant,
} from "@/modules/common/components/Button2";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { ConfirmActionButton } from "@/modules/common/components/ConfirmActionButton";
import { Link } from "@/modules/common/components/Link";
import { RelativeDate } from "@/modules/common/components/RelativeDate";
import { formatDate } from "@/modules/common/utils/formatDate";
import type {
  OwnShareGrant,
  ShareGrantGrantee,
} from "@sam-monorepo/application";
import {
  DELETED_CITIZEN_LABEL,
  GAME_ACTIONS,
  GranteeKind,
  GrantOperation,
} from "@sam-monorepo/domain";
import { FaBan, FaGlobe, FaPen, FaUsers } from "react-icons/fa";
import { MdEvent } from "react-icons/md";
import { revokeShareGrant } from "../../actions/revokeShareGrant";
import { formatCapabilityLabels } from "./catalogTexts";
import { ExcludedCitizensText } from "./ExcludedCitizensText";
import { canChooseGranteeKind, type GranteeKindOptions } from "./GranteeFields";
import { ShareGrantForm } from "./ShareGrantForm";
import { useShareGrantFormToggle } from "./useShareGrantFormToggle";
import { useSharingPopoverAction } from "./useSharingPopoverQuery";

interface Props extends GranteeKindOptions {
  readonly grant: OwnShareGrant;
  /** One clock for all grants of the list */
  readonly now: Date;
}

/** An active grant of the owner, with the form for its change on demand */
export const ShareGrantListItem = ({
  grant,
  now,
  ...granteeKindOptions
}: Props) => {
  const { isOpen, formId, toggleProps, closeForm } = useShareGrantFormToggle();

  return (
    <li className="flex flex-col gap-3 py-2">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
          <GranteeLabel grantee={grant.grantee} />
          {grant.grantee.kind !== GranteeKind.citizen && (
            <ExcludedCitizensText citizens={grant.grantee.excludedCitizens} />
          )}

          {grant.operation === GrantOperation.Request ? (
            <ActionNamesText actionNames={grant.actionNames} />
          ) : (
            <p className="text-neutral-400">
              {formatCapabilityLabels(grant.capabilityIds) || "Keine Daten"}
            </p>
          )}

          <p className="text-xs text-neutral-500">
            <TimeText grant={grant} now={now} />
          </p>
        </div>

        <div className="flex flex-none flex-col items-stretch gap-2 sm:flex-row">
          {canChooseGranteeKind(granteeKindOptions, grant.grantee.kind) && (
            <Button2
              {...toggleProps}
              variant={Button2Variant.Secondary}
              colorSchema={Button2ColorSchema.InteractionMuted}
            >
              <FaPen />
              Bearbeiten
            </Button2>
          )}

          <RevokeShareGrantButton grant={grant} />
        </div>
      </div>

      {isOpen && (
        <ShareGrantForm
          {...granteeKindOptions}
          id={formId}
          grant={grant}
          onClose={closeForm}
        />
      )}
    </li>
  );
};

interface GranteeLabelProps {
  readonly grantee: ShareGrantGrantee;
}

const GranteeLabel = ({ grantee }: GranteeLabelProps) => {
  switch (grantee.kind) {
    case GranteeKind.citizen:
      return grantee.citizen ? (
        <span className="break-words">
          <CitizenLink citizen={grantee.citizen} />
        </span>
      ) : (
        <span className="text-neutral-500">{DELETED_CITIZEN_LABEL}</span>
      );

    case GranteeKind.role: {
      const roleNames = grantee.roles.map((role) => role.name).join(", ");
      const label =
        grantee.roles.length === 1
          ? `Rolle ${roleNames}`
          : `Rollen ${roleNames}`;

      return (
        <span className="flex min-w-0 items-center gap-1.5">
          <FaUsers aria-hidden className="flex-none text-neutral-500" />
          <span className="truncate" title={label}>
            {label}
          </span>
        </span>
      );
    }

    case GranteeKind.everyone:
      return (
        <span className="flex items-center gap-1.5">
          <FaGlobe aria-hidden className="flex-none text-neutral-500" />
          Alle
        </span>
      );

    case GranteeKind.event_participants: {
      const label = `Teilnehmer von ${grantee.event.name}`;

      return (
        <span className="flex min-w-0 items-center gap-1.5">
          <MdEvent aria-hidden className="flex-none text-neutral-500" />
          <span className="truncate" title={label}>
            Teilnehmer von{" "}
            <Link
              href={`/app/events/${grantee.event.id}`}
              className="text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
            >
              {grantee.event.name}
            </Link>
          </span>
        </span>
      );
    }

    default:
      throw new Error(`Unknown grantee kind: ${grantee satisfies never}`);
  }
};

interface ActionNamesTextProps {
  readonly actionNames: readonly string[];
}

/** The actions of a grant for actions (decision 67), their names on demand */
const ActionNamesText = ({ actionNames }: ActionNamesTextProps) => {
  if (actionNames.length >= GAME_ACTIONS.length)
    return <p className="text-neutral-400">Alle Aktionen</p>;

  if (actionNames.length <= 0)
    return <p className="text-neutral-400">Keine Aktionen</p>;

  return (
    <details className="group text-neutral-400">
      <summary className="cursor-pointer list-none hover:text-white focus-visible:text-white active:text-neutral-300">
        <span className="mr-1 inline-block transition-transform group-open:rotate-90 motion-reduce:transition-none">
          &rsaquo;
        </span>
        {actionNames.length} von {GAME_ACTIONS.length} Aktionen
      </summary>

      <p className="mt-1 font-mono text-xs break-words text-neutral-500">
        {actionNames.join(", ")}
      </p>
    </details>
  );
};

interface TimeTextProps {
  readonly grant: OwnShareGrant;
  readonly now: Date;
}

/** A history grant has no end, thus it has no remaining time */
const TimeText = ({ grant, now }: TimeTextProps) => {
  const { operation } = grant;

  switch (operation) {
    case GrantOperation.Read:
    case GrantOperation.Request:
      return <ValidityText grant={grant} now={now} />;

    case GrantOperation.ReadHistory:
      return `Erstellt am ${formatDate(grant.createdAt)} · ohne Ende`;

    default:
      throw new Error(`Unknown grant operation: ${operation satisfies never}`);
  }
};

const ValidityText = ({ grant, now }: TimeTextProps) => {
  if (grant.startsAt > now)
    return grant.endsAt
      ? `Startet am ${formatDate(grant.startsAt)} · endet am ${formatDate(grant.endsAt)}`
      : `Startet am ${formatDate(grant.startsAt)} · ohne Ende`;

  if (!grant.endsAt) return `Seit ${formatDate(grant.startsAt)} · ohne Ende`;

  // The list shows the active grants of its last read
  if (grant.endsAt <= now) return "Abgelaufen";

  return (
    <>
      Seit {formatDate(grant.startsAt)} · endet{" "}
      <RelativeDate date={grant.endsAt} now={now} />
    </>
  );
};

interface RevokeShareGrantButtonProps {
  readonly grant: OwnShareGrant;
}

const RevokeShareGrantButton = ({ grant }: RevokeShareGrantButtonProps) => {
  const revoke = useSharingPopoverAction(revokeShareGrant);

  return (
    <ConfirmActionButton
      action={revoke}
      hiddenFields={[{ name: "grant_id", value: grant.id }]}
      title="Freigabe widerrufen?"
      confirmLabel="Widerrufen"
      trigger={(isPending) => (
        <Button2
          type="submit"
          variant={Button2Variant.Secondary}
          colorSchema={Button2ColorSchema.InteractionMuted}
          disabled={isPending}
        >
          {isPending ? <AsciiSpinner /> : <FaBan />}
          Widerrufen
        </Button2>
      )}
    />
  );
};
