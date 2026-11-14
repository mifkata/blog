import eslintPluginAstro from "eslint-plugin-astro";
import tseslint from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";

export default [
  {
    ignores: [
      "dist/**",
      ".astro/**",
      "storybook-static/**",
      "worktrees/**",
      ".worktrees/**",
      ".agents/**",
      ".claude/**",
      "node_modules/**",
    ],
  },
  ...eslintPluginAstro.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    plugins: {
      "@typescript-eslint": tseslint,
    },
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: "./tsconfig.json",
      },
    },
    rules: {
      ...tseslint.configs.recommended.rules,
      "no-restricted-syntax": [
        "error",
        { selector: "TSEnumDeclaration", message: "Use as const + unions." },
        {
          selector: "TSModuleDeclaration[kind='namespace']",
          message: "No namespaces.",
        },
      ],
      "no-warning-comments": [
        "error",
        { terms: ["stryker disable"], location: "start" },
      ],
    },
  },
];
