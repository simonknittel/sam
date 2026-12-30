import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import { sharedRules } from "./eslint.shared-rules.mjs";

// The configuration of the packages and of all apps, except apps/app.
// ESLint keeps the types of all these projects in memory, which is more than
// the default limit of Node.js (4 GB). Thus the `lint` script sets a higher
// limit.
const eslintConfig = defineConfig([
  ...tseslint.configs.recommendedTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  prettier,

  globalIgnores([
    // Has its own eslint.config.mjs and `lint` script
    "apps/app/**",

    "**/dist/**",
    "packages/database/src/generated/**",
    "packages/domain/src/remoteControlProgram/gameTelemetryProto/**",

    // These files belong to no tsconfig.json. The rules with type information
    // cannot examine them.
    "**/*.{js,cjs,mjs}",
    "**/vitest.config.{ts,mts}",
    "packages/database/prisma.config.ts",
    "apps/scripts/src/migrations/**",
  ]),

  {
    name: "shared-rules",
    languageOptions: {
      parserOptions: {
        project: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: sharedRules,
  },

  {
    name: "tests",
    files: [
      "**/*.test.ts",
      "apps/api/test/**",
      "apps/auth/test/**",
      "apps/playwright/**",
      "apps/relay/test/**",
      "packages/application/test/**",
    ],
    rules: {
      // The matchers of Vitest, for example `expect.any()`, have the type
      // `any`. A wrong value makes the test fail.
      "@typescript-eslint/no-base-to-string": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },
]);

export default eslintConfig;
