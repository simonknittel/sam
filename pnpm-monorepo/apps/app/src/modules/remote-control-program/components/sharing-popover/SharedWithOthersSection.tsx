"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import type { OwnShareGrant } from "@sam-monorepo/application";
import { GrantOperation } from "@sam-monorepo/domain";
import { useNow } from "next-intl";
import { useId, useRef, useState } from "react";
import { FaPlus } from "react-icons/fa";
import { GRANT_KINDS_TEXT } from "../../utils/remoteControlProgramTexts";
import { SHARE_GRANT_KIND_TEXTS } from "../../utils/shareGrantKinds";
import type { GranteeKindOptions } from "./GranteeFields";
import { ShareGrantForm } from "./ShareGrantForm";
import { ShareGrantListItem } from "./ShareGrantListItem";
import {
  SharingPopoverSection,
  SharingPopoverSubsection,
} from "./SharingPopoverSection";
import {
  SHARING_POPOVER_TAB_LABELS,
  SharingPopoverTab,
} from "./SharingPopoverTab";

/** The remaining times of the grants change each minute */
const CLOCK_INTERVAL_MILLISECONDS = 60_000;

const GRANT_OPERATIONS = [
  GrantOperation.Read,
  GrantOperation.ReadHistory,
  GrantOperation.Request,
];

interface Props extends Omit<GranteeKindOptions, "operation"> {
  /** The active grants of both kinds, the newest first */
  readonly grants: readonly OwnShareGrant[];
  /** The limit counts the grants of both kinds */
  readonly maximumActiveGrantCount: number;
}

/** The active grants and a new grant, in one list for each kind */
export const SharedWithOthersSection = ({
  grants,
  maximumActiveGrantCount,
  ...granteeChoices
}: Props) => {
  const now = useNow({ updateInterval: CLOCK_INTERVAL_MILLISECONDS });

  return (
    <SharingPopoverSection
      heading={SHARING_POPOVER_TAB_LABELS[SharingPopoverTab.Grants]}
    >
      <p className="text-sm text-neutral-400">{GRANT_KINDS_TEXT}</p>

      {GRANT_OPERATIONS.map((operation) => (
        <ShareGrantKindSection
          {...granteeChoices}
          key={operation}
          operation={operation}
          grants={grants.filter((grant) => grant.operation === operation)}
          now={now}
          isAtMaximum={grants.length >= maximumActiveGrantCount}
          maximumActiveGrantCount={maximumActiveGrantCount}
        />
      ))}
    </SharingPopoverSection>
  );
};

interface ShareGrantKindSectionProps extends GranteeKindOptions {
  /** The active grants of the kind */
  readonly grants: readonly OwnShareGrant[];
  /** One clock for all grants */
  readonly now: Date;
  /** The owner has the maximum of active grants of both kinds */
  readonly isAtMaximum: boolean;
  readonly maximumActiveGrantCount: number;
}

/** The active grants of one kind and a new grant of this kind */
const ShareGrantKindSection = ({
  grants,
  now,
  isAtMaximum,
  maximumActiveGrantCount,
  ...granteeKindOptions
}: ShareGrantKindSectionProps) => {
  const texts = SHARE_GRANT_KIND_TEXTS[granteeKindOptions.operation];

  return (
    <SharingPopoverSubsection heading={texts.listHeading}>
      {grants.length > 0 ? (
        <ul className="-my-2 divide-y divide-white/10">
          {grants.map((grant) => (
            <ShareGrantListItem key={grant.id} grant={grant} now={now} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-neutral-500">{texts.emptyListText}</p>
      )}

      {isAtMaximum ? (
        <p className="text-sm text-neutral-500">
          Du hast bereits {maximumActiveGrantCount} aktive Freigaben. Widerrufe
          zuerst eine davon, um eine neue zu erstellen.
        </p>
      ) : (
        <NewShareGrant {...granteeKindOptions} />
      )}
    </SharingPopoverSubsection>
  );
};

/** A button that shows the form for a new grant */
const NewShareGrant = (granteeKindOptions: GranteeKindOptions) => {
  const { operation } = granteeKindOptions;
  const [isFormOpen, setIsFormOpen] = useState(false);
  const formId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  /** The focus goes back to the button, because the form disappears */
  const closeForm = () => {
    setIsFormOpen(false);
    toggleRef.current?.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      <Button2
        ref={toggleRef}
        type="button"
        variant={Button2Variant.Secondary}
        aria-expanded={isFormOpen}
        aria-controls={isFormOpen ? formId : undefined}
        onClick={() => setIsFormOpen((isOpen) => !isOpen)}
        className="w-full"
      >
        <FaPlus />
        {SHARE_GRANT_KIND_TEXTS[operation].newGrantLabel}
      </Button2>

      {isFormOpen && (
        <ShareGrantForm
          {...granteeKindOptions}
          id={formId}
          onClose={closeForm}
        />
      )}
    </div>
  );
};
