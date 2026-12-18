import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const eslintConfig = [
  ...nextVitals,
  ...nextTypeScript,
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts"],
  },
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      // Server logs go through src/lib/logger.ts, which redacts personal data.
      "no-console": "error",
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
    // The logger writes to the console; command-line scripts print their results.
    files: ["src/lib/logger.ts", "scripts/**"],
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
