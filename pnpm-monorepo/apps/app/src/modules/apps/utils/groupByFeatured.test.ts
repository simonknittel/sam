import { describe, expect, test } from "vitest";
import { groupByFeatured } from "./groupByFeatured";
import { AppKind, type AppLink } from "./types";

const app = (
  kind: AppKind.Integrated | AppKind.External,
  name: string,
): AppLink => ({
  kind,
  name,
  slug: "tasks",
  href: "/app/tasks",
  description: "",
  image: null,
  tags: [],
  featured: false,
  aboutHref: null,
});

describe("groupByFeatured", () => {
  test("only favorites the app of the matching namespace when slugs collide", () => {
    const externalApp = app(AppKind.External, "External Tasks");

    const { favorites } = groupByFeatured(
      [app(AppKind.Integrated, "Tasks"), externalApp],
      new Set(["external:tasks"]),
    );

    expect(favorites).toEqual([externalApp]);
  });
});
