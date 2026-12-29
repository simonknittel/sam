const ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export class Html {
  constructor(readonly markup: string) {}
}

type HtmlValue = Html | string | readonly Html[];

const toMarkup = (value: HtmlValue): string => {
  if (value instanceof Html) return value.markup;
  if (typeof value === "string")
    return value.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? "");

  return value.map(toMarkup).join("");
};

/** Escapes each value that is not `Html` itself */
export const html = (
  strings: TemplateStringsArray,
  ...values: readonly HtmlValue[]
) =>
  new Html(
    strings.reduce(
      (markup, text, index) =>
        markup + toMarkup(values[index - 1] ?? "") + text,
    ),
  );
