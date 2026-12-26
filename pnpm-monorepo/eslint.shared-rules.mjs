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
