import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";

/**
 * The service is a host (see `docs/architecture/code-structure.md`): it calls
 * the use cases of `@sam-monorepo/application` and composes the ports of
 * `@sam-monorepo/infrastructure`. Only its composition root uses the Prisma
 * client.
 */
const COMPOSITION_ROOT = "applicationContext.ts";

const DATABASE_PACKAGE = "@sam-monorepo/database";

/**
 * Next.js, React, the modules of the app (`@/…`), `server-only` (a marker of
 * Next.js) and the other hosts
 */
const FORBIDDEN_IMPORT =
  /^(?:next|next\/.*|react|react\/.*|react-dom|react-dom\/.*|server-only|@\/.*|@sam-monorepo\/(?:app|lambda|collab|relay|scripts|playwright)(?:\/.*)?)$/;

/** Static imports, re-exports, side-effect imports and dynamic imports */
const IMPORT_SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;

/** The packages of the monorepo that the `package.json` of the service may list */
const ALLOWED_PACKAGES = [
  "@sam-monorepo/api-contract",
  "@sam-monorepo/application",
  "@sam-monorepo/changelog",
  "@sam-monorepo/database",
  "@sam-monorepo/domain",
  "@sam-monorepo/infrastructure",
  "@sam-monorepo/mcp",
];

const readImports = async () => {
  const fileNames = (await readdir(import.meta.dirname, { recursive: true }))
    .filter(
      (fileName) => fileName.endsWith(".ts") && !fileName.endsWith(".test.ts"),
    )
    .sort();

  return (
    await Promise.all(
      fileNames.map(async (fileName) => {
        const source = await readFile(join(import.meta.dirname, fileName), {
          encoding: "utf8",
        });

        return Array.from(source.matchAll(IMPORT_SPECIFIER), (match) => ({
          fileName,
          specifier: match[1] ?? "",
        }));
      }),
    )
  ).flat();
};

test("only the composition root uses the database package", async () => {
  expect(
    (await readImports())
      .filter(({ specifier }) => specifier.startsWith(DATABASE_PACKAGE))
      .map(({ fileName }) => fileName),
  ).toEqual([COMPOSITION_ROOT]);
});

test("the service does not import Next.js, React or a different host", async () => {
  expect(
    (await readImports()).filter(({ specifier }) =>
      FORBIDDEN_IMPORT.test(specifier),
    ),
  ).toEqual([]);
});

test("the service lists only the allowed packages of the monorepo", async () => {
  const manifest = JSON.parse(
    await readFile(join(import.meta.dirname, "..", "package.json"), {
      encoding: "utf8",
    }),
  ) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  const listedPackages = Object.keys({
    ...manifest.dependencies,
    ...manifest.devDependencies,
  })
    .filter((name) => name.startsWith("@sam-monorepo/"))
    .sort();

  expect(listedPackages).toEqual(ALLOWED_PACKAGES);
});
