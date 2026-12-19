import type { StateOfCapability } from "@/modules/remote-control-program/consumer/currentStates";
import type {
  DashboardWidget,
  DashboardWidgetType,
  StateCapabilityId,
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
  readonly Component: ComponentType<WidgetProps<Type>>;
}

/** For a widget without a state, or with its own frame, for example a key */
export const defineWidget = <Type extends DashboardWidgetType>(
  Component: ComponentType<WidgetProps<Type>>,
): WidgetDefinition<Type> => ({ Component });

export interface StateWidgetProps<
  Type extends DashboardWidgetType,
  Data,
> extends WidgetProps<Type> {
  readonly data: Data;
}

interface StateWidgetOptions<
  Type extends DashboardWidgetType,
  Id extends StateCapabilityId,
  Data,
> {
  readonly capabilityId: Id;
  /** The title without a label of the user. Null: the content tells it. */
  readonly title: string | null;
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
  Type extends DashboardWidgetType,
  Id extends StateCapabilityId,
  Data,
>({
  capabilityId,
  title,
  select,
  emptyText,
  Component,
}: StateWidgetOptions<Type, Id, Data>): WidgetDefinition<Type> => {
  const StateWidget = ({ widget }: WidgetProps<Type>) => (
    <StateDisplay
      capabilityId={capabilityId}
      title={widget.label ?? title}
      select={select}
      emptyText={emptyText}
      size={widget}
    >
      {(data) => <Component widget={widget} data={data} />}
    </StateDisplay>
  );

  return { Component: StateWidget };
};
