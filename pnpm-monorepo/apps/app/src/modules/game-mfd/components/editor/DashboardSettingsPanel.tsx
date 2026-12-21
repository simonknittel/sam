import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { TextInput } from "@/modules/common/components/form/TextInput";
import {
  DASHBOARD_NAME_MAXIMUM_LENGTH,
  DashboardSpacing,
} from "@sam-monorepo/domain";
import type { ChangeDraft, DashboardDraft } from "./dashboardDraft";
import { SPACING_LABELS } from "./editorTexts";

const SPACING_ITEMS = Object.values(DashboardSpacing).map((value) => ({
  value,
  label: SPACING_LABELS[value],
}));

interface Props {
  readonly draft: DashboardDraft;
  readonly onChange: ChangeDraft;
}

export const DashboardSettingsPanel = ({ draft, onChange }: Props) => (
  <div className="flex flex-col gap-4">
    <div>
      <TextInput
        label="Name des Dashboards"
        value={draft.name}
        maxLength={DASHBOARD_NAME_MAXIMUM_LENGTH}
        onChange={(event) => {
          const name = event.target.value;
          onChange((current) => ({ ...current, name }));
        }}
      />
    </div>

    <div>
      <p className="mb-2 text-white/90">Abstand zwischen den Widgets</p>
      <RadioGroup
        name="spacing"
        label="Abstand zwischen den Widgets"
        items={SPACING_ITEMS}
        value={draft.spacing}
        onChange={(spacing) => onChange((current) => ({ ...current, spacing }))}
      />
    </div>
  </div>
);
