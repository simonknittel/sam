import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";

/**
 * The MCP server, the Lambda functions and a later backend use this package
 * without Next.js and without React. Thus the package must not import them,
 * the modules of the app (`@/…`), `server-only` (a marker of Next.js) or a
 * host. The packages `infrastructure` and `mcp` are in the layers above this
 * package: they import it, thus it must not import them. The use cases use the
 * schemas of `api-contract`, but they do not know the routes and the client.
 */
const FORBIDDEN_IMPORT =
  /^(?:next|next\/.*|react|react\/.*|react-dom|react-dom\/.*|server-only|@\/.*|@sam-monorepo\/(?:app|lambda|collab|scripts|playwright|infrastructure|mcp)(?:\/.*)?|@sam-monorepo\/api-contract\/.*)$/;

/** Static imports, re-exports, side-effect imports and dynamic imports */
const IMPORT_SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;

/** The dependency directions of `docs/architecture/code-structure.md` */
const ALLOWED_PACKAGES = [
  "@sam-monorepo/api-contract",
  "@sam-monorepo/database",
  "@sam-monorepo/domain",
  "@sam-monorepo/wiki-editor",
];

test("the package does not import Next.js, React, a host or the layers above it", async () => {
  const fileNames = (await readdir(import.meta.dirname, { recursive: true }))
    .filter((fileName) => fileName.endsWith(".ts"))
    .sort();

  const imports = await Promise.all(
    fileNames.map(async (fileName) => {
      const source = await readFile(join(import.meta.dirname, fileName), {
        encoding: "utf8",
      });

      return Array.from(source.matchAll(IMPORT_SPECIFIER), (match) => ({
        fileName,
        specifier: match[1] ?? "",
      }));
    }),
  ).then((importsPerFile) => importsPerFile.flat());

  // Makes sure that the pattern still finds the imports of the package
  expect(imports.length).toBeGreaterThan(0);

  expect(
    imports.filter(({ specifier }) => FORBIDDEN_IMPORT.test(specifier)),
  ).toEqual([]);
});

test("the package lists only the allowed packages of the monorepo", async () => {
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

/**
 * The Prisma schema files of the tables of the Remote Control Program: the
 * grants, the runtimes, the watch leases, the states, the raw frames and the
 * feeds. The test finds each model of these files.
 */
const REMOTE_CONTROL_PROGRAM_SCHEMA_FILES = [
  "remote_control_program.prisma",
  "log_analyzer.prisma",
];

const REMOTE_CONTROL_PROGRAM_MODULE = "remoteControlProgram";

const SCHEMA_MODELS_DIRECTORY = join(
  import.meta.dirname,
  "..",
  "..",
  "database",
  "prisma",
  "models",
);

const MODEL_NAME = /^model (\w+) \{/gm;

const readSchemaFiles = (fileNames: readonly string[]) =>
  Promise.all(
    fileNames.map((fileName) =>
      readFile(join(SCHEMA_MODELS_DIRECTORY, fileName), { encoding: "utf8" }),
    ),
  );

/** The fields of the other models whose type is one of the models */
const readRelationFields = async (modelNames: readonly string[]) => {
  const fileNames = (await readdir(SCHEMA_MODELS_DIRECTORY)).filter(
    (fileName) => !REMOTE_CONTROL_PROGRAM_SCHEMA_FILES.includes(fileName),
  );
  const relationField = new RegExp(
    `^\\s+(\\w+)\\s+(?:${modelNames.join("|")})(?:\\[\\]|\\?)?\\s`,
    "gm",
  );

  return (await readSchemaFiles(fileNames)).flatMap((schema) =>
    Array.from(schema.matchAll(relationField), (match) => match[1] ?? ""),
  );
};

/**
 * The consumers read the data of the Remote Control Program only through its
 * use cases, which apply the grants. Thus only the module of the Remote
 * Control Program uses its tables: the Prisma models, the relation fields of
 * the other models, and the table names in raw SQL.
 */
test("only the module of the Remote Control Program uses its tables", async () => {
  const modelNames = (
    await readSchemaFiles(REMOTE_CONTROL_PROGRAM_SCHEMA_FILES)
  ).flatMap((schema) =>
    Array.from(schema.matchAll(MODEL_NAME), (match) => match[1] ?? ""),
  );
  const relationFields = await readRelationFields(modelNames);

  // Makes sure that the patterns still find the models and the relations
  expect(modelNames).toContain("ShareGrant");
  expect(modelNames).toContain("RemoteControlProgramActionRequest");
  expect(relationFields).toContain("ownedShareGrants");
  expect(relationFields).toContain("sentActionRequests");

  const delegateNames = modelNames.map(
    (modelName) => `${modelName.charAt(0).toLowerCase()}${modelName.slice(1)}`,
  );
  const tableUse = new RegExp(
    [
      `\\.(?:${delegateNames.join("|")})\\b`,
      `\\b(?:${relationFields.join("|")})\\b`,
      `"(?:${modelNames.join("|")})"`,
    ].join("|"),
  );

  const fileNames = (await readdir(import.meta.dirname, { recursive: true }))
    .filter(
      (fileName) =>
        fileName.endsWith(".ts") &&
        !fileName.endsWith(".test.ts") &&
        !fileName.startsWith(`${REMOTE_CONTROL_PROGRAM_MODULE}/`),
    )
    .sort();

  const filesWithTableUse = (
    await Promise.all(
      fileNames.map(async (fileName) => {
        const source = await readFile(join(import.meta.dirname, fileName), {
          encoding: "utf8",
        });
        return tableUse.test(source) ? [fileName] : [];
      }),
    )
  ).flat();

  expect(filesWithTableUse).toEqual([]);
});
