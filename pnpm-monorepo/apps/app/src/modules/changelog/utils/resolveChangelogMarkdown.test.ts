import { expect, test } from "vitest";
import { resolveChangelogMarkdown } from "./resolveChangelogMarkdown";

test("gives absolute addresses and the labels of the links to the sharing popover", () => {
  const markdown = resolveChangelogMarkdown(
    {
      markdown: [
        "Unter [IAM > Einstellungen](/app/iam/settings) legst du **jetzt** die [Freigaben](sharing-popover:grants) fest, siehe [Extern](https://example.com/docs).",
        "",
        "[![Die Event-Liste](../assets/events.png)](../assets/events.png)",
      ].join("\n"),
      images: [
        {
          path: "../assets/events.png",
          image: {
            src: "/_next/static/media/events.1a2b3c.png",
            width: 480,
            height: 320,
          },
        },
      ],
    },
    new URL("https://sam.example.com"),
  );

  expect(markdown).toBe(
    [
      "Unter [IAM > Einstellungen](https://sam.example.com/app/iam/settings) legst du **jetzt** die Freigaben fest, siehe [Extern](https://example.com/docs).",
      "",
      "[![Die Event-Liste](https://sam.example.com/_next/static/media/events.1a2b3c.png)](https://sam.example.com/_next/static/media/events.1a2b3c.png)",
    ].join("\n"),
  );
});
