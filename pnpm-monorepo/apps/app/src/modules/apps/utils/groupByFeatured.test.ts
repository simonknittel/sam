import { AppTag } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { groupByFeatured } from "./groupByFeatured";
import { AppKind, type AppLink } from "./types";

const app = (
  kind: AppKind.Integrated | AppKind.External,
  slug: string,
  name: string,
  featured = false,
): AppLink => ({
  kind,
  name,
  slug,
  href: `/app/${slug}`,
  description: "",
  imageSrc: null,
  tags: [],
  featured,
  opensExternally: false,
  aboutHref: null,
});

const integratedApp = (slug: string, name: string, featured?: boolean) =>
  app(AppKind.Integrated, slug, name, featured);

const externalApp = (slug: string, name: string, featured?: boolean) =>
  app(AppKind.External, slug, name, featured);

const redactedApp = (name: string): AppLink => ({
  kind: AppKind.Redacted,
  name,
  tags: [AppTag.System],
  featured: false,
});

const names = (apps: AppLink[] | undefined) => apps?.map((app) => app.name);

describe("groupByFeatured", () => {
  const apps: AppLink[] = [
    integratedApp("wiki", "Wiki", true),
    integratedApp("account", "Account"),
    externalApp("silo-request", "SILO-Anfrage", true),
    redactedApp("Redacted"),
  ];

  test("sorts favorites alphabetically", () => {
    const { favorites } = groupByFeatured(
      apps,
      new Set(["integrated:wiki", "integrated:account"]),
    );

    expect(names(favorites)).toEqual(["Account", "Wiki"]);
  });

  test("only favorites the app of the matching namespace when slugs collide", () => {
    const collidingApps: AppLink[] = [
      integratedApp("tasks", "Tasks"),
      externalApp("tasks", "External Tasks"),
    ];

    const { favorites } = groupByFeatured(
      collidingApps,
      new Set(["external:tasks"]),
    );

    expect(names(favorites)).toEqual(["External Tasks"]);
  });
});
