import type { DashboardWidget } from "@sam-monorepo/domain";
import { DashboardSpacing } from "@sam-monorepo/domain";
import { WidgetBody } from "../../widgets/WidgetHost";
import { HudPanel } from "../hud/HudPanel";
import { HudTile } from "../hud/HudTile";

interface Props {
  readonly widget: DashboardWidget;
}

/** One widget that fills its parent, with sample data */
export const WidgetPreview = ({ widget }: Props) => (
  <div className="size-full" inert>
    <HudPanel
      columns={widget.width}
      rows={widget.height}
      spacing={DashboardSpacing.None}
    >
      <HudTile
        x={0}
        y={0}
        width={widget.width}
        height={widget.height}
        accentColor={widget.accent_color}
      >
        <WidgetBody widget={widget} />
      </HudTile>
    </HudPanel>
  </div>
);
