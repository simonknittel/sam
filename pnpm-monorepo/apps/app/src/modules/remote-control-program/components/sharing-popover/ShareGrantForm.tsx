"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import {
  Button2,
  Button2ColorSchema,
  Button2Variant,
} from "@/modules/common/components/Button2";
import Note from "@/modules/common/components/Note";
import {
  CapabilityId,
  GranteeKind,
  GrantOperation,
  LIVE_WINDOW_HOURS,
} from "@sam-monorepo/domain";
import { useState, type FormEvent } from "react";
import { FaShareNodes } from "react-icons/fa6";
import { createShareGrant } from "../../actions/createShareGrant";
import { HISTORY_UPLOADED_DATA_TEXT } from "../../utils/remoteControlProgramTexts";
import { ShareGrantFormField } from "../../utils/shareGrantFormFields";
import { SHARE_GRANT_KIND_TEXTS } from "../../utils/shareGrantKinds";
import { CapabilityFields } from "./CapabilityFields";
import {
  getDefaultGranteeKind,
  GranteeFields,
  type GranteeKindOptions,
} from "./GranteeFields";
import { useSharingPopoverAction } from "./useSharingPopoverQuery";
import { ValidityFields } from "./ValidityFields";

interface FormProblem {
  readonly field: ShareGrantFormField;
  readonly message: string;
}

/** The checks that the browser cannot do with the attributes of the fields */
const findFormProblem = (formData: FormData): FormProblem | null => {
  const granteeKind = formData.get(ShareGrantFormField.GranteeKind);

  if (
    granteeKind === GranteeKind.citizen &&
    !formData.get(ShareGrantFormField.CitizenId)
  )
    return {
      field: ShareGrantFormField.CitizenId,
      message: "Wähle einen Citizen aus.",
    };

  if (
    granteeKind === GranteeKind.role &&
    formData.getAll(ShareGrantFormField.RoleIds).length <= 0
  )
    return {
      field: ShareGrantFormField.RoleIds,
      message: "Wähle mindestens eine Rolle aus.",
    };

  if (
    granteeKind === GranteeKind.event_participants &&
    !formData.get(ShareGrantFormField.EventId)
  )
    return {
      field: ShareGrantFormField.EventId,
      message: "Wähle ein Event aus.",
    };

  if (formData.getAll(ShareGrantFormField.CapabilityIds).length <= 0)
    return {
      field: ShareGrantFormField.CapabilityIds,
      message: "Wähle aus, welche Daten du teilst.",
    };

  return null;
};

interface Props extends GranteeKindOptions {
  readonly id: string;
  /** After a new grant, and after "Abbrechen" */
  readonly onClose: () => void;
}

/**
 * The form for a new grant of one kind. The fields keep their values after an
 * error: the form does not use `<form action>`, which React resets after the
 * action.
 */
export const ShareGrantForm = ({
  id,
  onClose,
  ...granteeKindOptions
}: Props) => {
  const { operation } = granteeKindOptions;
  const createGrant = useSharingPopoverAction(createShareGrant);
  const { state, isPending, submitWithoutReset } = useAction(createGrant, {
    errorToast: false,
    onSuccess: onClose,
  });
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [granteeKind, setGranteeKind] = useState(() =>
    getDefaultGranteeKind(granteeKindOptions),
  );
  const getProblemMessage = (field: ShareGrantFormField) =>
    problem?.field === field ? problem.message : null;
  const capabilitiesError = getProblemMessage(
    ShareGrantFormField.CapabilityIds,
  );
  const texts = SHARE_GRANT_KIND_TEXTS[operation];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    const newProblem = findFormProblem(new FormData(event.currentTarget));
    setProblem(newProblem);

    if (newProblem) {
      event.preventDefault();
      return;
    }

    submitWithoutReset(event);
  };

  return (
    <form
      id={id}
      onSubmit={handleSubmit}
      aria-label={texts.newGrantLabel}
      className="flex flex-col gap-4 rounded-secondary border border-white/10 p-3"
    >
      <input
        type="hidden"
        name={ShareGrantFormField.Operation}
        value={operation}
      />

      <GranteeFields
        {...granteeKindOptions}
        label={texts.granteeQuestion}
        granteeKind={granteeKind}
        onGranteeKindChange={setGranteeKind}
        citizenError={getProblemMessage(ShareGrantFormField.CitizenId)}
        rolesError={getProblemMessage(ShareGrantFormField.RoleIds)}
        eventError={getProblemMessage(ShareGrantFormField.EventId)}
        onGranteeChange={() => setProblem(null)}
      />

      {operation === GrantOperation.Request ? (
        <ActionFields />
      ) : (
        <CapabilityFields />
      )}

      <KindFields operation={operation} granteeKind={granteeKind} />

      {capabilitiesError && (
        <div role="alert">
          <Note type="error" message={capabilitiesError} />
        </div>
      )}

      <ActionErrorNote state={state} />

      <div className="flex justify-end gap-2">
        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          colorSchema={Button2ColorSchema.InteractionMuted}
          onClick={onClose}
        >
          Abbrechen
        </Button2>

        <Button2 type="submit" disabled={isPending}>
          {isPending ? <AsciiSpinner /> : <FaShareNodes />}
          Freigeben
        </Button2>
      </div>
    </form>
  );
};

/**
 * A grant for actions gives all actions of the game (decision of the owner
 * of 2026-12-18), thus the owner chooses no actions
 */
const ActionFields = () => (
  <>
    <input
      type="hidden"
      name={ShareGrantFormField.CapabilityIds}
      value={CapabilityId.GameActions}
    />

    <Note
      type="warning"
      message="Wer diese Freigabe hat, kann alle Aktionen in deinem Spiel auslösen, auch die Selbstzerstörung deines Schiffs."
    />
  </>
);

interface KindFieldsProps {
  readonly operation: GrantOperation;
  readonly granteeKind: GranteeKind;
}

/**
 * A history grant has no validity: it is valid until the owner revokes it.
 * A grant for actions has the validity of a live grant.
 */
const KindFields = ({ operation, granteeKind }: KindFieldsProps) => {
  switch (operation) {
    case GrantOperation.Read:
    case GrantOperation.Request: {
      const isEventGrantee = granteeKind === GranteeKind.event_participants;

      return (
        <ValidityFields
          key={String(isEventGrantee)}
          isEventGrantee={isEventGrantee}
        />
      );
    }

    case GrantOperation.ReadHistory:
      return (
        <p className="text-xs text-white/40">
          Die Verlaufsfreigabe gilt für deine Daten, die älter als{" "}
          {LIVE_WINDOW_HOURS} Stunden sind, auch für die von vor der Freigabe,
          bis du sie widerrufst. {HISTORY_UPLOADED_DATA_TEXT}
        </p>
      );

    default:
      throw new Error(`Unknown grant operation: ${operation satisfies never}`);
  }
};
