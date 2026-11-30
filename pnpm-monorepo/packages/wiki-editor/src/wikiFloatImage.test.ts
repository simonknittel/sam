import { DOMParser } from "@tiptap/pm/model";
import { renderToHTMLString } from "@tiptap/static-renderer";
import { describe, expect, test } from "vitest";
import { getWikiEditorExtensions, getWikiEditorSchema } from "./index.js";

const schema = getWikiEditorSchema();
const extensions = getWikiEditorExtensions();

const SOURCE = "https://files.example.com/cm123";

const paragraphWithFloatImage = (attrs: Readonly<Record<string, unknown>>) => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "wikiFloatImage", attrs },
        { type: "text", text: "Fließtext" },
      ],
    },
  ],
});

/** The same renderer the read-only page view uses (WikiPageStaticContent) */
const render = (content: unknown) =>
  renderToHTMLString({
    content: schema.nodeFromJSON(content),
    extensions,
  });

describe("the floated image", () => {
  test("renders the float side and width on the anchor around the image", () => {
    const html = render(
      paragraphWithFloatImage({
        src: SOURCE,
        floatSide: "right",
        widthPx: 320,
      }),
    );

    expect(html).toMatch(
      /<a [^>]*data-wiki-float-image=""[^>]*data-float-side="right"/,
    );
    expect(html).toMatch(/<a [^>]*style="[^"]*float: right/);
    expect(html).toMatch(
      /<a [^>]*data-width-px="320"[^>]*style="[^"]*width: 320px; max-width: 100%/,
    );
    expect(html).toContain(
      `<img loading="lazy" decoding="async" src="${SOURCE}"/>`,
    );
  });

  test("defaults to the left side and carries no block-position attribute", () => {
    const html = render(paragraphWithFloatImage({ src: SOURCE }));

    expect(html).toMatch(/<a [^>]*data-float-side="left"/);
    // The block image's `align` margins must not reach the anchor
    expect(html).not.toMatch(/<a [^>]*data-align/);
    expect(html).not.toMatch(/<a [^>]*style="[^"]*margin/);
  });

  test("is parsed before the link mark when the markup is pasted back", () => {
    const { rules } = DOMParser.fromSchema(schema);
    const floatImageRule = rules.findIndex(
      (rule) => rule.tag === "a[data-wiki-float-image]",
    );
    const linkRule = rules.findIndex((rule) => rule.mark === "link");

    expect(floatImageRule).toBeGreaterThanOrEqual(0);
    expect(linkRule).toBeGreaterThanOrEqual(0);
    expect(floatImageRule).toBeLessThan(linkRule);
  });
});
