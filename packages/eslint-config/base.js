import js from "@eslint/js";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import turboConfig from "eslint-config-turbo/flat";
import importPlugin from "eslint-plugin-import";
import globals from "globals";

const importOrderRule = [
  "error",
  {
    groups: [
      ["builtin", "external"],
      ["internal"],
      ["parent", "sibling", "index", "object"],
      ["type"],
    ],
    pathGroups: [{ pattern: "@/**", group: "internal" }],
    pathGroupsExcludedImportTypes: ["builtin"],
    alphabetize: { order: "asc", caseInsensitive: true },
    "newlines-between": "always",
    sortTypesGroup: true,
    "newlines-between-types": "always",
  },
];

const unusedVarsRule = [
  "error",
  { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
];

const ignoredPaths = [
  "**/.next/**",
  "**/.next-e2e/**",
  "**/build/**",
  "**/coverage/**",
  "**/dist/**",
  "**/generated/**",
  "**/migrations/**",
  "**/vendor/**",
  "**/*.min.*",
  "**/.notes/**",
  "**/.references/**",
];

// Also covers chained forms such as Playwright's `test.describe.only`.
const focusedTestSelector =
  "MemberExpression[property.name='only']:matches([object.name=/^(describe|it|test|suite)$/], [object.object.name=/^(describe|it|test|suite)$/], [object.object.object.name=/^(describe|it|test|suite)$/])";

function typescriptBlock(registerPlugins) {
  const block = {
    files: ["**/*.{ts,tsx}"],
    rules: {
      ...tsPlugin.configs["eslint-recommended"].overrides[0].rules,
      ...tsPlugin.configs.recommended.rules,
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": unusedVarsRule,
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", disallowTypeAnnotations: false },
      ],
      "import/order": importOrderRule,
      "import/no-duplicates": "error",
    },
  };

  if (registerPlugins) {
    block.languageOptions = { parser: tsParser };
    block.plugins = {
      "@typescript-eslint": tsPlugin,
      import: importPlugin,
    };
  }

  return block;
}

function javascriptBlock(registerPlugins) {
  const block = {
    files: ["**/*.{js,jsx,mjs,cjs}"],
    rules: {
      "no-unused-vars": unusedVarsRule,
      "import/order": importOrderRule,
      "import/no-duplicates": "error",
    },
  };

  if (registerPlugins) {
    block.plugins = { import: importPlugin };
  }

  return block;
}

/** Build the shared TypeScript/Turborepo config. */
export function createBaseConfig({ registerPlugins = true } = {}) {
  const typescriptConfig = typescriptBlock(registerPlugins);
  const javascriptConfig = javascriptBlock(registerPlugins);

  return [
    { ignores: ignoredPaths },
    {
      files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],

      rules: {
        ...js.configs.recommended.rules,
        curly: ["error", "all"],
      },
    },
    {
      files: ["**/*.{test,spec}.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
      rules: {
        "no-restricted-syntax": [
          "error",
          {
            selector: focusedTestSelector,
            message: "Focused tests must not be committed.",
          },
        ],
      },
    },
    {
      files: ["**/*.{js,mjs,cjs}"],
      languageOptions: { globals: globals.node },
    },
    {
      files: ["**/*.jsx"],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    ...turboConfig,
    javascriptConfig,
    {
      files: ["**/*.cjs"],
      plugins: { import: importPlugin },
    },
    typescriptConfig,
    {
      ...typescriptConfig,
      files: ["**/*.{mts,cts}"],
      languageOptions: { parser: tsParser },
      plugins: { "@typescript-eslint": tsPlugin, import: importPlugin },
    },
  ];
}

const config = createBaseConfig();

export default config;
