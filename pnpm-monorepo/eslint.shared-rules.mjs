/**
 * The rules that apply to the whole monorepo. ESLint uses only the
 * configuration file that is nearest to a file, thus eslint.config.mjs and
 * apps/app/eslint.config.mjs both import them.
 *
 * @type {import("eslint").Linter.RulesRecord}
 */
export const sharedRules = {
  "@typescript-eslint/consistent-type-imports": [
    "error",
    {
      prefer: "type-imports",
      fixStyle: "inline-type-imports",
    },
  ],

  "@typescript-eslint/prefer-nullish-coalescing": "off",

  "@typescript-eslint/ban-ts-comment": [
    "warn",
    {
      "ts-expect-error": "allow-with-description",
      "ts-ignore": true,
      "ts-nocheck": "allow-with-description",
      "ts-check": false,
    },
  ],

  // Interfaces often need a function that returns a promise, also when an
  // implementation has nothing to wait for. `no-floating-promises` finds a
  // forgotten `await`.
  "@typescript-eslint/require-await": "off",

  // The code compares enums with text from the database, the game and error
  // messages. TypeScript refuses the comparison of two different enums.
  "@typescript-eslint/no-unsafe-enum-comparison": "off",

  "@typescript-eslint/no-empty-function": [
    "error",
    {
      allow: ["arrowFunctions"],
    },
  ],

  "@typescript-eslint/no-unused-vars": [
    "error",
    {
      argsIgnorePattern: "^_",
      ignoreRestSiblings: true,
    },
  ],

  // Some JSX attributes get handlers that return a promise: the URL state
  // setters of nuqs, the `refetch()` of tRPC, the notification mutations
  // and the async items of the command menu. React ignores the promise.
  "@typescript-eslint/no-misused-promises": [
    2,
    {
      checksVoidReturn: {
        attributes: false,
      },
    },
  ],

  "@typescript-eslint/restrict-template-expressions": [
    "error",
    {
      // For the `satisfies never` check of exhaustive `switch` statements
      allowNever: true,
    },
  ],
};
