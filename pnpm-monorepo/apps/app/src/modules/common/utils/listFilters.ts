import {
  createLoader,
  parseAsArrayOf,
  parseAsString,
  parseAsStringLiteral,
  type ParserMap,
  type SearchParams,
  type SingleParserBuilder,
} from "nuqs/server";
import { createCursorPaginationLoader } from "../CursorPagination/createCursorPaginationLoader";
import type { CursorDirection } from "../CursorPagination/cursorPaginationParsers";

enum ListFilterKind {
  Choice = "choice",
  MultiChoice = "multi_choice",
  Text = "text",
  DateRange = "date_range",
}

export interface FilterChoice<Value extends string = string> {
  readonly value: Value;
  readonly label: string;
  /** Groups the choices of a multi select filter */
  readonly group?: string;
}

/**
 * One value. Without `choices`, the URL can hold any value, and the sidebar
 * gets the choices when it renders (for example the citizens of the list).
 */
export interface ChoiceFilterInput<Value extends string = string> {
  readonly kind: ListFilterKind.Choice;
  readonly label: string;
  readonly choices?: readonly FilterChoice<Value>[];
  readonly defaultValue: Value;
  /** Gives the order of the list and keeps all entries (see `sortFilter`) */
  readonly isSort?: boolean;
  /**
   * The list sorts its entries in the browser, thus a change does not render
   * the page on the server again
   */
  readonly sortsInBrowser?: boolean;
}

/**
 * Any number of values, none for all. Without `choices`, the URL can hold any
 * value, and the sidebar gets the choices when it renders.
 */
interface MultiChoiceFilterInput<Value extends string = string> {
  readonly kind: ListFilterKind.MultiChoice;
  readonly label: string;
  readonly choices?: readonly FilterChoice<Value>[];
  /**
   * The loader keeps only this number of values. The values come from the
   * URL, thus without a limit anyone could give the database an `IN` of any
   * length.
   */
  readonly maxValues: number;
}

interface TextFilterInput {
  readonly kind: ListFilterKind.Text;
  readonly label: string;
  readonly placeholder?: string;
}

/** Two URL parameters with a day each ("YYYY-MM-DD") */
interface DateRangeFilterInput {
  readonly kind: ListFilterKind.DateRange;
  readonly label: string;
  readonly fromName: string;
  readonly toName: string;
}

type ListFilterInput =
  | ChoiceFilterInput
  | MultiChoiceFilterInput
  | TextFilterInput
  | DateRangeFilterInput;

/**
 * What the sidebar filters get: plain data, thus a server component can give
 * it to a client component
 */
export type ListFilterField<Input extends ListFilterInput = ListFilterInput> =
  Input & {
    /** The URL parameter. A date range uses `fromName` and `toName`. */
    readonly name: string;
    /** Each change goes back to the first page of a list with pagination */
    readonly resetsPagination: boolean;
  };

export type ChoiceFilterField<Value extends string = string> = ListFilterField<
  ChoiceFilterInput<Value>
>;
export type MultiChoiceFilterField = ListFilterField<MultiChoiceFilterInput>;
export type TextFilterField = ListFilterField<TextFilterInput>;
export type DateRangeFilterField = ListFilterField<DateRangeFilterInput>;

export interface DateRangeValue {
  readonly from: string | null;
  readonly to: string | null;
}

type ListFilterValue<Input extends ListFilterInput> =
  Input extends ChoiceFilterInput<infer Value>
    ? Value
    : Input extends MultiChoiceFilterInput<infer Value>
      ? Value[]
      : Input extends TextFilterInput
        ? string | null
        : Input extends DateRangeFilterInput
          ? DateRangeValue
          : never;

type ListFilterInputs = Readonly<Record<string, ListFilterInput>>;

type ListFilterValues<Inputs extends ListFilterInputs> = {
  readonly [Key in keyof Inputs]: ListFilterValue<Inputs[Key]>;
};

interface CursorPaginationValues {
  readonly cursor: string | null;
  readonly direction: CursorDirection;
}

/**
 * The filters of a list that hide entries. Plain data, thus a server component
 * can give it to the reset link of the empty list.
 */
export interface ActiveListFilters {
  /** The URL parameters that the reset removes */
  readonly names: readonly string[];
}

/**
 * The choices of filters that the definition does not know, for example from
 * the database. The keys are the keys of the filters.
 */
type ListFilterChoices<Inputs extends ListFilterInputs> = {
  readonly [Key in keyof Inputs]?: readonly FilterChoice[];
};

interface ListFilterSet<
  Inputs extends ListFilterInputs,
  Values = ListFilterValues<Inputs>,
> {
  readonly fields: {
    readonly [Key in keyof Inputs]: ListFilterField<Inputs[Key]>;
  };
  /** The parsers of all URL parameters, for example for a serializer */
  readonly parsers: ParserMap;
  /**
   * An unknown or malformed value of the URL gives the default. A filter with
   * `choices` here or in the definition accepts only these values. Give the
   * same choices as to the sidebar filter.
   */
  readonly load: (
    searchParams: Promise<SearchParams> | SearchParams,
    choices?: ListFilterChoices<Inputs>,
  ) => Promise<Values>;
  /**
   * Null if no filter hides an entry: each filter has its default, and a sort
   * does not count. A method, because the implementation of
   * `defineListFilters` can only take the values of each overload with the
   * bivariant parameter of a method.
   */
  getActiveFilters(values: Values): ActiveListFilters | null;
}

export const choiceFilter = <Value extends string>(
  input: Omit<ChoiceFilterInput<Value>, "kind" | "defaultValue"> & {
    readonly defaultValue: NoInfer<Value>;
  },
): ChoiceFilterInput<Value> => ({ kind: ListFilterKind.Choice, ...input });

/** The choice of the order of a list. The URL parameter is usually `sort`. */
export const sortFilter = <Value extends string>(input: {
  readonly choices: readonly FilterChoice<Value>[];
  readonly defaultValue: NoInfer<Value>;
  /** See `ChoiceFilterInput` */
  readonly sortsInBrowser?: boolean;
}): ChoiceFilterInput<Value> =>
  choiceFilter({ label: "Sortierung", ...input, isSort: true });

const DEFAULT_MAX_FILTER_VALUES = 100;

export const multiChoiceFilter = <Value extends string = string>(
  input: Omit<MultiChoiceFilterInput<Value>, "kind" | "maxValues"> & {
    readonly maxValues?: number;
  },
): MultiChoiceFilterInput<Value> => ({
  kind: ListFilterKind.MultiChoice,
  maxValues: DEFAULT_MAX_FILTER_VALUES,
  ...input,
});

export const textFilter = (
  input: Omit<TextFilterInput, "kind">,
): TextFilterInput => ({ kind: ListFilterKind.Text, ...input });

export const dateRangeFilter = (
  input: Omit<DateRangeFilterInput, "kind" | "fromName" | "toName"> &
    Partial<Pick<DateRangeFilterInput, "fromName" | "toName">>,
): DateRangeFilterInput => ({
  kind: ListFilterKind.DateRange,
  fromName: "from",
  toName: "to",
  ...input,
});

const getChoiceValues = (choices: readonly FilterChoice[]) =>
  choices.map((choice) => choice.value);

type ParserWithDefault<Value> = ReturnType<
  SingleParserBuilder<Value>["withDefault"]
>;

/**
 * The parser of the URL parameter of a filter, for the loader and the sidebar
 * filter. With choices, a value that is not a choice gives the default, and a
 * list of values keeps only the choices. A date range has two parameters.
 */
export function getFilterParser<Value extends string>(
  field: ChoiceFilterField<Value>,
  choices?: readonly FilterChoice<Value>[],
): ParserWithDefault<Value>;

export function getFilterParser(
  field: MultiChoiceFilterField,
  choices?: readonly FilterChoice[],
): ParserWithDefault<string[]>;

export function getFilterParser(
  field: TextFilterField,
): SingleParserBuilder<string>;

export function getFilterParser(
  field: DateRangeFilterField,
): Readonly<Record<string, SingleParserBuilder<string>>>;

export function getFilterParser(
  field: ListFilterField,
  choices?: readonly FilterChoice[],
): unknown {
  switch (field.kind) {
    case ListFilterKind.Choice: {
      const offeredChoices = choices ?? field.choices;
      return (
        offeredChoices
          ? parseAsStringLiteral(getChoiceValues(offeredChoices))
          : parseAsString
      ).withDefault(field.defaultValue);
    }

    case ListFilterKind.MultiChoice: {
      const offeredChoices = choices ?? field.choices;
      return parseAsArrayOf(
        offeredChoices
          ? parseAsStringLiteral(getChoiceValues(offeredChoices))
          : parseAsString,
      ).withDefault([]);
    }

    case ListFilterKind.Text:
      return parseAsString;

    case ListFilterKind.DateRange:
      return {
        [field.fromName]: parseAsString,
        [field.toName]: parseAsString,
      };

    default:
      throw new Error(
        `Unknown list filter: ${JSON.stringify(field satisfies never)}`,
      );
  }
}

const getParsers = (
  field: ListFilterField,
  choices?: readonly FilterChoice[],
): ParserMap => {
  switch (field.kind) {
    case ListFilterKind.Choice:
      return { [field.name]: getFilterParser(field, choices) };

    case ListFilterKind.MultiChoice:
      return { [field.name]: getFilterParser(field, choices) };

    case ListFilterKind.Text:
      return { [field.name]: getFilterParser(field) };

    case ListFilterKind.DateRange:
      return getFilterParser(field);

    default:
      throw new Error(
        `Unknown list filter: ${JSON.stringify(field satisfies never)}`,
      );
  }
};

const getValue = (field: ListFilterField, raw: Record<string, unknown>) => {
  switch (field.kind) {
    case ListFilterKind.Choice:
    case ListFilterKind.Text:
      return raw[field.name];

    case ListFilterKind.MultiChoice:
      return (raw[field.name] as string[]).slice(0, field.maxValues);

    case ListFilterKind.DateRange:
      return { from: raw[field.fromName], to: raw[field.toName] };

    default:
      throw new Error(
        `Unknown list filter: ${JSON.stringify(field satisfies never)}`,
      );
  }
};

const getNames = (field: ListFilterField) => Object.keys(getParsers(field));

const isActive = (field: ListFilterField, value: unknown) => {
  switch (field.kind) {
    case ListFilterKind.Choice:
      return !field.isSort && value !== field.defaultValue;

    case ListFilterKind.MultiChoice:
      return Array.isArray(value) && value.length > 0;

    case ListFilterKind.Text:
      return typeof value === "string" && value.trim() !== "";

    case ListFilterKind.DateRange: {
      const range = value as DateRangeValue;
      return range.from !== null || range.to !== null;
    }

    default:
      throw new Error(
        `Unknown list filter: ${JSON.stringify(field satisfies never)}`,
      );
  }
};

/**
 * The filters of one list: the key of each filter is its URL parameter. The
 * server component of the list loads the values with `load`, the sidebar
 * gives each field of `fields` to its filter component. A list with cursor
 * pagination also loads `cursor` and `direction`, and each filter change goes
 * back to the first page.
 *
 * A client component that imports a definition also imports the values of
 * its choices. Thus only server components import a definition that uses a
 * value of the package `application`.
 */
export function defineListFilters<Inputs extends ListFilterInputs>(
  inputs: Inputs,
): ListFilterSet<Inputs>;

export function defineListFilters<Inputs extends ListFilterInputs>(
  inputs: Inputs,
  options: { readonly cursorPagination: true },
): ListFilterSet<Inputs, ListFilterValues<Inputs> & CursorPaginationValues>;

export function defineListFilters<Inputs extends ListFilterInputs>(
  inputs: Inputs,
  { cursorPagination = false }: { readonly cursorPagination?: boolean } = {},
) {
  const fields = Object.fromEntries(
    Object.entries(inputs).map(([name, input]) => [
      name,
      { ...input, name, resetsPagination: cursorPagination },
    ]),
  ) as Record<string, ListFilterField>;

  const getAllParsers = (
    choices: Readonly<Record<string, readonly FilterChoice[] | undefined>>,
  ): ParserMap =>
    Object.fromEntries(
      Object.entries(fields).flatMap(([key, field]) =>
        Object.entries(getParsers(field, choices[key])),
      ),
    );

  const parsers = getAllParsers({});

  const load = async (
    searchParams: Promise<SearchParams> | SearchParams,
    choices: Readonly<Record<string, readonly FilterChoice[] | undefined>> = {},
  ) => {
    const choiceParsers = getAllParsers(choices);
    const loader = cursorPagination
      ? createCursorPaginationLoader(choiceParsers)
      : createLoader(choiceParsers);
    const raw: Record<string, unknown> = loader(await searchParams);

    return {
      ...(cursorPagination
        ? { cursor: raw.cursor, direction: raw.direction }
        : {}),
      ...Object.fromEntries(
        Object.entries(fields).map(([key, field]) => [
          key,
          getValue(field, raw),
        ]),
      ),
    };
  };

  const activeFilters: ActiveListFilters = {
    names: [
      ...Object.values(fields)
        .filter(
          (field) => field.kind !== ListFilterKind.Choice || !field.isSort,
        )
        .flatMap(getNames),
      ...(cursorPagination ? ["cursor", "direction"] : []),
    ],
  };

  return {
    fields,
    parsers,
    load,
    getActiveFilters(values: Readonly<Record<string, unknown>>) {
      return Object.entries(fields).some(([key, field]) =>
        isActive(field, values[key]),
      )
        ? activeFilters
        : null;
    },
  };
}
