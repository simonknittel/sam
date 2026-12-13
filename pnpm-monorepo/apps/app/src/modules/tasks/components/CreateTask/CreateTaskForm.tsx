"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { useCanChooseCitizens } from "@/modules/citizen/hooks/useCanChooseCitizens";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DateTimeInput } from "@/modules/common/components/form/DateTimeInput";
import { NumberInput } from "@/modules/common/components/form/NumberInput";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { Textarea } from "@/modules/common/components/form/Textarea";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { Link } from "@/modules/common/components/Link";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import { useRolesContext } from "@/modules/roles/components/RolesContext";
import { createTask } from "@/modules/tasks/actions/createTask";
import { TaskRewardType, TaskVisibility } from "@sam-monorepo/database/browser";
import {
  TASK_DESCRIPTION_MAX_LENGTH,
  TASK_REWARD_TEXT_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useState } from "react";
import { FaChevronRight, FaSave } from "react-icons/fa";
import { TaskDescriptionHint } from "../TaskDescriptionHint";
import { RequiredRoles } from "./RequiredRoles";

enum Step {
  Description = "Description",
  Visibility = "Visibility",
  Reward = "Reward",
  Other = "Other",
}

interface Props {
  readonly className?: string;
  readonly onSuccess?: () => void;
}

export const CreateTaskForm = ({ className, onSuccess }: Props) => {
  const authentication = useAuthentication();
  if (!authentication) throw new Error("Forbidden");
  const canChooseCitizens = useCanChooseCitizens();
  const canChooseRoles = useRolesContext().roles.length > 0;
  const showPersonalizedAndGroup = authentication.authorize("task", "create", [
    {
      key: "taskVisibility",
      value: `${TaskVisibility.PERSONALIZED}`,
    },
  ]);
  const showNewSilc = authentication.authorize("task", "create", [
    {
      key: "taskRewardType",
      value: TaskRewardType.NEW_SILC,
    },
  ]);

  const [step, setStep] = useState<Step>(Step.Description);
  const { state, formAction, getDefaultValueWithFallback } = useAction(
    createTask,
    {
      errorToast: false,
      onSuccess,
    },
  );
  const [visibility, setVisibility] = useState<string>(TaskVisibility.PUBLIC);
  const [rewardType, setRewardType] = useState<string>(TaskRewardType.TEXT);

  return (
    <form action={formAction} className={clsx(className)}>
      <div className="-mt-2 mb-6 flex flex-wrap justify-center">
        <button
          type="button"
          onClick={() => setStep(Step.Description)}
          className={clsx(
            "flex h-12 items-center justify-center gap-2 border border-brand-red-700 px-3 uppercase first:rounded-l last:rounded-r",
            {
              "bg-brand-red-500 text-white": step === Step.Description,
              "text-brand-red-500 hover:border-brand-red-300 hover:text-brand-red-300":
                step !== Step.Description,
            },
          )}
        >
          1. Briefing
        </button>

        <button
          type="button"
          onClick={() => setStep(Step.Visibility)}
          className={clsx(
            "flex h-12 items-center justify-center gap-2 border border-brand-red-700 px-3 uppercase first:rounded-l last:rounded-r",
            {
              "bg-brand-red-500 text-white": step === Step.Visibility,
              "text-brand-red-500 hover:border-brand-red-300 hover:text-brand-red-300":
                step !== Step.Visibility,
            },
          )}
        >
          2. Zielgruppe
        </button>

        <button
          type="button"
          onClick={() => setStep(Step.Reward)}
          className={clsx(
            "flex h-12 items-center justify-center gap-2 border border-brand-red-700 px-3 uppercase first:rounded-l last:rounded-r",
            {
              "bg-brand-red-500 text-white": step === Step.Reward,
              "text-brand-red-500 hover:border-brand-red-300 hover:text-brand-red-300":
                step !== Step.Reward,
            },
          )}
        >
          3. Belohnung
        </button>

        <button
          type="button"
          onClick={() => setStep(Step.Other)}
          className={clsx(
            "flex h-12 items-center justify-center gap-2 border border-brand-red-700 px-3 uppercase first:rounded-l last:rounded-r",
            {
              "bg-brand-red-500 text-white": step === Step.Other,
              "text-brand-red-500 hover:border-brand-red-300 hover:text-brand-red-300":
                step !== Step.Other,
            },
          )}
        >
          4. Sonstiges
        </button>
      </div>

      <div
        className={clsx({
          block: step === Step.Description,
          hidden: step !== Step.Description,
        })}
      >
        <TextInput
          name="title"
          label="Titel"
          maxLength={TASK_TITLE_MAX_LENGTH}
          defaultValue={getDefaultValueWithFallback("title", "")}
          required
          autoFocus
        />

        <Textarea
          name="description"
          label="Briefing"
          hint={<TaskDescriptionHint />}
          maxLength={TASK_DESCRIPTION_MAX_LENGTH}
          defaultValue={getDefaultValueWithFallback("description", "")}
          className="mt-4"
          classNameTextarea="h-64"
        />

        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          onClick={() => setStep(Step.Visibility)}
          className="mt-4 ml-auto"
        >
          <FaChevronRight />
          Weiter
        </Button2>
      </div>

      <div
        className={clsx({
          block: step === Step.Visibility,
          hidden: step !== Step.Visibility,
        })}
      >
        <p className="mt-4">Typ</p>
        <RadioGroup
          label="Typ der Zielgruppe"
          name="visibility"
          items={[
            {
              value: TaskVisibility.PUBLIC,
              label: "Öffentlich",
              hint: "Dieser Task kann von jedem angenommen und erfüllt werden.",
            },
            ...(showPersonalizedAndGroup
              ? [
                  {
                    value: TaskVisibility.PERSONALIZED,
                    label: "Personalisiert",
                    hint: "Dieser Task kann nur von dem adressierten Citizen gesehen werden und muss von diesem erfüllt werden. Werden mehrere Citizen angegeben, wird dieser Task für jeden dupliziert.",
                  },
                  {
                    value: TaskVisibility.GROUP,
                    label: "Gruppe",
                    hint: "Dieser Task kann nur von der adressierten Gruppe gesehen werden und muss von dieser erfüllt werden.",
                  },
                ]
              : []),
          ]}
          value={visibility}
          onChange={setVisibility}
          className="mt-2"
        />

        {visibility === TaskVisibility.PUBLIC && (
          <>
            <NumberInput
              name="assignmentLimit"
              label="Teilnehmerlimit"
              hint="optional"
              defaultValue={getDefaultValueWithFallback(
                "assignmentLimit",
                undefined,
              )}
              min={1}
              labelClassName="mt-4"
            />

            <RequiredRoles className="mt-4" />

            <label className="mt-4 mb-2 block">
              Soll dieser Task für die anderen Rollen versteckt werden?
            </label>
            <YesNoCheckbox name="hiddenForOtherRoles" />
          </>
        )}

        {(visibility === TaskVisibility.PERSONALIZED ||
          visibility === TaskVisibility.GROUP) && (
          <>
            <CitizenInput name="assignedToId" multiple className="mt-4" />

            <label className="mt-4 mb-2 block">
              Kann dieser Task selbstständig abgeschlossen werden?
            </label>
            <YesNoCheckbox name="canSelfComplete" />
          </>
        )}

        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          onClick={() => setStep(Step.Reward)}
          className="mt-4 ml-auto"
        >
          <FaChevronRight />
          Weiter
        </Button2>
      </div>

      <div
        className={clsx({
          block: step === Step.Reward,
          hidden: step !== Step.Reward,
        })}
      >
        <p className="mt-4">Typ</p>
        <RadioGroup
          label="Typ der Belohnung"
          name="rewardType"
          items={[
            {
              value: TaskRewardType.TEXT,
              label: "Freitext",
              hint: (
                <>
                  Beispiel:{" "}
                  <span className="italic">
                    &ldquo;500.000 aUEC pro Helm&rdquo;
                  </span>
                </>
              ),
            },
            ...(showNewSilc
              ? [
                  {
                    value: TaskRewardType.NEW_SILC,
                    label: "Neue SILC",
                    hint: "Diese SILC werden neu ausgegeben.",
                  },
                ]
              : []),
          ]}
          value={rewardType}
          onChange={setRewardType}
          className="mt-2"
        />

        {rewardType === TaskRewardType.NEW_SILC && (
          <NumberInput
            name="rewardSilcValue"
            label="SILC (pro Citizen)"
            defaultValue={getDefaultValueWithFallback("rewardSilcValue", 1)}
            required
            min={1}
            labelClassName="mt-4"
          />
        )}

        {rewardType === TaskRewardType.TEXT && (
          <Textarea
            name="rewardTypeTextValue"
            label="Text"
            hint={
              <>
                optional, max.{" "}
                {TASK_REWARD_TEXT_MAX_LENGTH.toLocaleString("de-DE")} Zeichen,{" "}
                <Link
                  href="https://github.github.com/gfm/"
                  target="_blank"
                  className="text-brand-red-500 hover:text-brand-red-300 focus-visible:text-brand-red-300"
                >
                  GitHub Flavored Markdown-Support
                </Link>
              </>
            }
            maxLength={TASK_REWARD_TEXT_MAX_LENGTH}
            defaultValue={getDefaultValueWithFallback(
              "rewardTypeTextValue",
              "",
            )}
            className="mt-4"
            classNameTextarea="h-64"
          />
        )}

        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          onClick={() => setStep(Step.Other)}
          className="mt-4 ml-auto"
        >
          <FaChevronRight />
          Weiter
        </Button2>
      </div>

      <div
        className={clsx({
          block: step === Step.Other,
          hidden: step !== Step.Other,
        })}
      >
        <DateTimeInput
          name="expiresAt"
          label="Ablaufdatum"
          hint="optional"
          defaultValue={getDefaultValueWithFallback("expiresAt", "")}
          className="mt-4"
        />

        <NumberInput
          name="repeatable"
          label="Wie oft kann dieser Task insgesamt erfüllt werden?"
          defaultValue={getDefaultValueWithFallback("repeatable", 1)}
          required
          min={1}
          labelClassName="mt-4"
        />

        {(canChooseRoles || canChooseCitizens) && (
          <fieldset className="mt-4">
            <legend className="mb-1">Manager</legend>
            <p className="text-xs text-gray-400">
              optional. Manager können den Task wie du bearbeiten, Erfüllungen
              bestätigen und ihn abbrechen.
            </p>

            {canChooseRoles && (
              <RolePicker
                mode={ItemPickerMode.Multiple}
                name="managerRoleId[]"
                label="Rollen"
                className="mt-2"
              />
            )}

            {canChooseCitizens && (
              <CitizenInput name="managerCitizenId" multiple className="mt-2" />
            )}
          </fieldset>
        )}

        <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
          Speichern
        </SubmitButton>
      </div>

      <ActionErrorNote className="mt-4" state={state} />
    </form>
  );
};
