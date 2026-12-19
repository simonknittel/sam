"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2 } from "@/modules/common/components/Button2";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { useMediaQuery } from "@base-ui/react/unstable-use-media-query";
import {
  DASHBOARD_NAME_MAXIMUM_LENGTH,
  DashboardTemplateId,
} from "@sam-monorepo/domain";
import dynamic from "next/dynamic";
import { useState } from "react";
import { FaPlus } from "react-icons/fa";
import { createGameMfdDashboard } from "../../actions/createGameMfdDashboard";
import { DASHBOARD_TEMPLATE_TEXTS } from "../../utils/dashboardTemplateTexts";

/** Only in the browser: the widgets are large, and nobody reads them here */
const TemplatePreview = dynamic(
  () => import("./TemplatePreview").then((module) => module.TemplatePreview),
  { ssr: false },
);

/** Below the `sm` breakpoint of Tailwind */
const PHONE_QUERY = "(width < 40rem)";

/** In the dialog of the create menu, and on the list without own dashboards */
export const CreateDashboardForm = () => {
  /** No success hook: the action opens the new dashboard */
  const { state, isPending, submitWithoutReset } = useAction(
    createGameMfdDashboard,
    { errorToast: false },
  );
  const isPhone = useMediaQuery(PHONE_QUERY, {});
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<DashboardTemplateId | null>(null);
  const templateId =
    selectedTemplateId ??
    (isPhone ? DashboardTemplateId.Phone : DashboardTemplateId.Pilot);
  /** Null: the name follows the template until the user changes it */
  const [name, setName] = useState<string | null>(null);

  return (
    <form onSubmit={submitWithoutReset}>
      <fieldset>
        <legend className="mb-2 text-white/90">Vorlage</legend>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {Object.values(DashboardTemplateId).map((id) => (
            <TemplateOption
              key={id}
              templateId={id}
              isSelected={id === templateId}
              onSelect={() => setSelectedTemplateId(id)}
            />
          ))}
        </div>
      </fieldset>

      <TextInput
        name="name"
        label="Name"
        value={name ?? DASHBOARD_TEMPLATE_TEXTS[templateId].name}
        onChange={(event) => setName(event.target.value)}
        maxLength={DASHBOARD_NAME_MAXIMUM_LENGTH}
        required
        className="mt-4"
      />

      <ActionErrorNote className="mt-4" state={state} />

      <div className="mt-4 flex justify-end">
        <Button2 type="submit" disabled={isPending}>
          {isPending ? <AsciiSpinner /> : <FaPlus />}
          Anlegen
        </Button2>
      </div>
    </form>
  );
};

interface TemplateOptionProps {
  readonly templateId: DashboardTemplateId;
  readonly isSelected: boolean;
  readonly onSelect: () => void;
}

const TemplateOption = ({
  templateId,
  isSelected,
  onSelect,
}: TemplateOptionProps) => {
  const { name, description } = DASHBOARD_TEMPLATE_TEXTS[templateId];

  return (
    <label className="relative flex cursor-pointer flex-col overflow-hidden rounded-secondary border border-neutral-700 outline-offset-2 outline-interaction-700 hover:border-neutral-500 has-checked:border-interaction-500 has-checked:bg-interaction-500/10 has-focus-visible:outline-2">
      <input
        type="radio"
        name="templateId"
        value={templateId}
        checked={isSelected}
        onChange={onSelect}
        aria-label={name}
        className="sr-only"
      />

      {/* The keys of the preview do nothing, thus nobody can reach them */}
      <div inert aria-hidden className="aspect-video bg-black">
        <TemplatePreview templateId={templateId} />
      </div>

      <span className="p-2">
        <span className="block font-bold">{name}</span>
        <span className="block text-xs text-neutral-400">{description}</span>
      </span>
    </label>
  );
};
