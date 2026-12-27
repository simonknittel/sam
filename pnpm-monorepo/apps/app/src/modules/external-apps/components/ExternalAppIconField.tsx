import {
  EXTERNAL_APP_ICON_LABELS,
  ExternalAppIcon,
} from "@sam-monorepo/domain";
import { renderExternalAppIcon } from "../utils/externalAppIcons";

interface Props {
  readonly defaultValue: ExternalAppIcon;
}

export const ExternalAppIconField = ({ defaultValue }: Props) => (
  <fieldset>
    <legend className="text-white/90">Icon</legend>

    <div className="mt-2 flex flex-wrap gap-1">
      {Object.values(ExternalAppIcon).map((icon) => (
        <label
          key={icon}
          title={EXTERNAL_APP_ICON_LABELS[icon]}
          className="flex size-10 cursor-pointer items-center justify-center rounded-secondary border border-neutral-800 bg-neutral-900 text-lg text-neutral-500 outline-offset-2 outline-interaction-700 hover:text-neutral-300 active:text-neutral-200 has-checked:border-interaction-500 has-checked:text-interaction-500 has-focus-visible:outline-2"
        >
          <input
            type="radio"
            name="icon"
            value={icon}
            defaultChecked={icon === defaultValue}
            aria-label={EXTERNAL_APP_ICON_LABELS[icon]}
            className="sr-only"
          />
          {renderExternalAppIcon(icon)}
        </label>
      ))}
    </div>
  </fieldset>
);
