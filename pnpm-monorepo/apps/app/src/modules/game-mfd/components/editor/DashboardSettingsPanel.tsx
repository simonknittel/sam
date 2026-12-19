import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { TextInput } from "@/modules/common/components/form/TextInput";
import {
  DASHBOARD_NAME_MAXIMUM_LENGTH,
  DashboardAccentColor,
  DashboardSpacing,
} from "@sam-monorepo/domain";
import { ACCENT_COLORS } from "../../utils/accentColors";
import type { ChangeDraft, DashboardDraft } from "./dashboardDraft";
import { SPACING_LABELS } from "./editorTexts";

const ACCENT_COLOR_ITEMS = Object.values(DashboardAccentColor).map((value) => {
  const { name, hue, chroma, lightness } = ACCENT_COLORS[value];

  return {
    value,
    label: name,
    icon: (
      <span
        className="block size-3 rounded-full"
        style={{ background: `oklch(${lightness} ${chroma} ${hue})` }}
      />
    ),
  };
});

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
      <p className="mb-2 text-white/90">Farbe</p>
      <RadioGroup
        name="accentColor"
        label="Farbe"
        className="flex-wrap"
        items={ACCENT_COLOR_ITEMS}
        value={draft.accentColor}
        onChange={(accentColor) =>
          onChange((current) => ({ ...current, accentColor }))
        }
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
