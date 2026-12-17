import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const eslintConfig = [
  ...nextVitals,
  ...nextTypeScript,
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"],
  },
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      // warn and info stay allowed until HARD-03 adds src/lib/logger.ts; the server logs use them on purpose.
      "no-console": ["error", { allow: ["error", "warn", "info"] }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "no-warning-comments": ["warn", { terms: ["todo", "fixme", "hack"], location: "start" }],
    },
  },
  {
    // Command-line scripts print their results.
    files: ["scripts/**"],
    rules: { "no-console": "off" },
  },
  {
    // A warning, not an error: files over the limit need a reason in the PR until they are split.
    files: ["src/**/*.{ts,tsx}"],
    rules: { "max-lines": ["warn", { max: 300, skipBlankLines: true, skipComments: true }] },
  },
  // Last, so formatting rules that would fight Prettier are switched off.
  prettier,
];

export default eslintConfig;
