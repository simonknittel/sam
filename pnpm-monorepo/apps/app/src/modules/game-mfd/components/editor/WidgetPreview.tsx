import type {
  DashboardAccentColor,
  StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { DashboardSpacing } from "@sam-monorepo/domain";
import { WidgetBody } from "../../widgets/WidgetHost";
import { HudPanel } from "../hud/HudPanel";
import { HudTile } from "../hud/HudTile";

interface Props {
  readonly widget: StoredDashboardWidget;
  readonly accentColor: DashboardAccentColor;
}

/** One widget that fills its parent, with sample data */
export const WidgetPreview = ({ widget, accentColor }: Props) => (
  <div className="size-full" inert>
    <HudPanel
      columns={widget.width}
      rows={widget.height}
      accentColor={accentColor}
      spacing={DashboardSpacing.None}
    >
      <HudTile x={0} y={0} width={widget.width} height={widget.height}>
        <WidgetBody widget={widget} />
      </HudTile>
    </HudPanel>
  </div>
);
