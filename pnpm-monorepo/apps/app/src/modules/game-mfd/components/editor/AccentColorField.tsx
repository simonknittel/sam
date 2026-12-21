import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { DashboardAccentColor } from "@sam-monorepo/domain";
import { ACCENT_COLORS } from "../../utils/accentColors";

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

interface Props {
  readonly value: DashboardAccentColor;
  readonly onChange: (accentColor: DashboardAccentColor) => void;
}

export const AccentColorField = ({ value, onChange }: Props) => (
  <div>
    <p className="mb-2 text-white/90">Farbe</p>
    <RadioGroup
      name="accentColor"
      label="Farbe"
      className="flex-wrap"
      items={ACCENT_COLOR_ITEMS}
      value={value}
      onChange={onChange}
    />
  </div>
);
