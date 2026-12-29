import { expect, test } from "vitest";
import { resolveChangelogMarkdown } from "./resolveChangelogMarkdown.js";

test("removes the images and gives absolute addresses or the labels of the links", () => {
  const markdown = resolveChangelogMarkdown(
    [
      "Unter [IAM > Einstellungen](/app/iam/settings) legst du **jetzt** die [Freigaben](sharing-popover:grants) fest, siehe [Extern](https://example.com/docs).",
      "",
      "[![Die Event-Liste](../assets/events.png)](../assets/events.png)",
      "![](../assets/events.png)",
      "",
      "- Die [große Ansicht](../assets/events.png) ist neu",
      "- ![](../assets/events.png)",
    ].join("\n"),
    new URL("https://sam.example.com"),
  );

  expect(markdown).toBe(
    [
      "Unter [IAM > Einstellungen](https://sam.example.com/app/iam/settings) legst du **jetzt** die Freigaben fest, siehe [Extern](https://example.com/docs).",
      "",
      "- Die große Ansicht ist neu",
    ].join("\n"),
  );
});
