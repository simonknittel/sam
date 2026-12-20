import type { StateOfCapability } from "@/modules/remote-control-program/consumer/currentStates";
import {
  DASHBOARD_WIDGETS,
  type DashboardWidget,
  type DashboardWidgetSize,
  type DashboardWidgetType,
  type DashboardWidgetTypeWithCapability,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import type { ComponentType } from "react";
import { StateDisplay } from "./StateDisplay";

/** The widget of the document with the settings of its type */
export type WidgetOfType<Type extends DashboardWidgetType> = DashboardWidget & {
  readonly type: Type;
};

interface WidgetProps<Type extends DashboardWidgetType> {
  readonly widget: WidgetOfType<Type>;
}

/**
 * How the app shows one type of widget. The catalog of the domain package has
 * the name, the sizes and the settings of the type.
 */
export interface WidgetDefinition<Type extends DashboardWidgetType> {
  /**
   * It has one arrangement for the design size, with all its content. It must
   * not read the width and the height of the widget: `HudScale` scales it.
   */
  readonly Component: ComponentType<WidgetProps<Type>>;
  readonly getDesignSize: (widget: WidgetOfType<Type>) => DashboardWidgetSize;
}

const getDefaultSize = (widget: DashboardWidget): DashboardWidgetSize =>
  DASHBOARD_WIDGETS[widget.type].sizes.default;

/**
 * For a widget without a state, or with its own frame, for example a key. The
 * design size is the default size, if the widget does not need a different one.
 */
export const defineWidget = <Type extends DashboardWidgetType>(
  Component: ComponentType<WidgetProps<Type>>,
  getDesignSize: WidgetDefinition<Type>["getDesignSize"] = getDefaultSize,
): WidgetDefinition<Type> => ({ Component, getDesignSize });

export interface StateWidgetProps<
  Type extends DashboardWidgetType,
  Data,
> extends WidgetProps<Type> {
  readonly data: Data;
}

interface StateWidgetOptions<
  Id extends StateCapabilityId,
  Type extends DashboardWidgetTypeWithCapability<Id>,
  Data,
> {
  /** One of the states of the catalog, because the dashboard watches these */
  readonly capabilityId: Id;
  /**
   * The name of the type is the title without a label of the user. False: the
   * content tells it, thus only a widget without data has the title.
   */
  readonly hasTitle?: boolean;
  /** The part of the state that the widget shows. Null: the game gives none. */
  readonly select: (state: StateOfCapability<Id>) => Data | null;
  /** When `select` gives null, for example "NO VEHICLE" */
  readonly emptyText: string;
  readonly Component: ComponentType<StateWidgetProps<Type, Data>>;
}

/**
 * For a widget that shows a part of one state. Its component gets the part
 * and never sees a missing one: the frame, the title, the age of an old value
 * and the texts without data come from `StateDisplay`.
 */
export const defineStateWidget = <
  Id extends StateCapabilityId,
  Type extends DashboardWidgetTypeWithCapability<Id>,
  Data,
>({
  capabilityId,
  hasTitle = true,
  select,
  emptyText,
  Component,
}: StateWidgetOptions<Id, Type, Data>): WidgetDefinition<Type> => {
  const StateWidget = ({ widget }: WidgetProps<Type>) => (
    <StateDisplay
      capabilityId={capabilityId}
      title={widget.label ?? DASHBOARD_WIDGETS[widget.type].name}
      hasTitle={hasTitle || widget.label !== null}
      select={select}
      emptyText={emptyText}
      designSize={getDefaultSize(widget)}
    >
      {(data) => <Component widget={widget} data={data} />}
    </StateDisplay>
  );

  return { Component: StateWidget, getDesignSize: getDefaultSize };
};
