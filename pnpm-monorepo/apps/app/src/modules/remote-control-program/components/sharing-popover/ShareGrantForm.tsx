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
import type { OwnShareGrant } from "@sam-monorepo/application";
import {
  GranteeKind,
  GrantOperation,
  LIVE_WINDOW_HOURS,
  MAXIMUM_EXCLUDED_CITIZENS,
} from "@sam-monorepo/domain";
import { useState, type FormEvent } from "react";
import { FaFloppyDisk, FaShareNodes } from "react-icons/fa6";
import { createShareGrant } from "../../actions/createShareGrant";
import { updateShareGrant } from "../../actions/updateShareGrant";
import { HISTORY_UPLOADED_DATA_TEXT } from "../../utils/remoteControlProgramTexts";
import {
  EXCLUDED_CITIZEN_IDS_FIELD_NAME,
  ShareGrantFormField,
} from "../../utils/shareGrantFormFields";
import { SHARE_GRANT_KIND_TEXTS } from "../../utils/shareGrantKinds";
import { ActionNameFields } from "./ActionNameFields";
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

  if (
    formData.getAll(EXCLUDED_CITIZEN_IDS_FIELD_NAME).length >
    MAXIMUM_EXCLUDED_CITIZENS
  )
    return {
      field: ShareGrantFormField.ExcludedCitizenIds,
      message: `Du kannst höchstens ${MAXIMUM_EXCLUDED_CITIZENS} Citizens ausnehmen.`,
    };

  if (
    formData.get(ShareGrantFormField.Operation) === GrantOperation.Request &&
    formData.getAll(ShareGrantFormField.ActionNames).length <= 0
  )
    return {
      field: ShareGrantFormField.ActionNames,
      message: "Wähle mindestens eine Aktion aus.",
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
  /**
   * The grant that the owner changes. Null for a new grant. A later value
   * does not change the fields.
   */
  readonly grant: OwnShareGrant | null;
  /** After the save, and after "Abbrechen" */
  readonly onClose: () => void;
}

/**
 * The form for a new grant of one kind, or for the change of a grant. The
 * kind of a grant cannot change. The fields keep their values after an error:
 * the form does not use `<form action>`, which React resets after the action.
 */
export const ShareGrantForm = ({
  id,
  grant,
  onClose,
  ...granteeKindOptions
}: Props) => {
  const { operation } = granteeKindOptions;
  const saveGrant = useSharingPopoverAction(
    grant ? updateShareGrant : createShareGrant,
  );
  const { state, isPending, submitWithoutReset } = useAction(saveGrant, {
    errorToast: false,
    onSuccess: onClose,
  });
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [granteeKind, setGranteeKind] = useState(
    () => grant?.grantee.kind ?? getDefaultGranteeKind(granteeKindOptions),
  );
  const getProblemMessage = (field: ShareGrantFormField) =>
    problem?.field === field ? problem.message : null;
  const selectionError =
    getProblemMessage(ShareGrantFormField.CapabilityIds) ??
    getProblemMessage(ShareGrantFormField.ActionNames);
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
      aria-label={grant ? texts.editGrantLabel : texts.newGrantLabel}
      className="flex flex-col gap-4 rounded-secondary border border-white/10 p-3"
    >
      <input
        type="hidden"
        name={ShareGrantFormField.Operation}
        value={operation}
      />
      {grant && (
        <input
          type="hidden"
          name={ShareGrantFormField.GrantId}
          value={grant.id}
        />
      )}

      <GranteeFields
        {...granteeKindOptions}
        label={texts.granteeQuestion}
        currentGrantee={grant?.grantee ?? null}
        granteeKind={granteeKind}
        onGranteeKindChange={setGranteeKind}
        citizenError={getProblemMessage(ShareGrantFormField.CitizenId)}
        rolesError={getProblemMessage(ShareGrantFormField.RoleIds)}
        eventError={getProblemMessage(ShareGrantFormField.EventId)}
        excludedCitizensError={getProblemMessage(
          ShareGrantFormField.ExcludedCitizenIds,
        )}
        onGranteeChange={() => setProblem(null)}
      />

      {operation === GrantOperation.Request ? (
        <ActionNameFields currentActionNames={grant?.actionNames ?? []} />
      ) : (
        <CapabilityFields currentCapabilityIds={grant?.capabilityIds ?? null} />
      )}

      <KindFields
        operation={operation}
        grant={grant}
        granteeKind={granteeKind}
      />

      {selectionError && (
        <div role="alert">
          <Note type="error" message={selectionError} />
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
          <SubmitLabel isPending={isPending} isNew={!grant} />
        </Button2>
      </div>
    </form>
  );
};

interface SubmitLabelProps {
  readonly isPending: boolean;
  readonly isNew: boolean;
}

const SubmitLabel = ({ isPending, isNew }: SubmitLabelProps) => {
  const Icon = isNew ? FaShareNodes : FaFloppyDisk;

  return (
    <>
      {isPending ? <AsciiSpinner /> : <Icon />}
      {isNew ? "Freigeben" : "Speichern"}
    </>
  );
};

interface KindFieldsProps {
  readonly operation: GrantOperation;
  readonly grant: OwnShareGrant | null;
  readonly granteeKind: GranteeKind;
}

/**
 * A history grant has no validity: it is valid until the owner revokes it.
 * A grant for actions has the validity of a live grant.
 */
const KindFields = ({ operation, grant, granteeKind }: KindFieldsProps) => {
  switch (operation) {
    case GrantOperation.Read:
    case GrantOperation.Request: {
      const isEventGrantee = granteeKind === GranteeKind.event_participants;

      return (
        <ValidityFields
          key={String(isEventGrantee)}
          currentValidity={grant}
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
