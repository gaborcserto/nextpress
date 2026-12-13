import config from "@nextpress/eslint-config/next";

const workspaceConfig = [
  ...config,
  {
    // This is a library, not a Next.js app: hosts own routing and supply
    // already-authorized media elements, so Next's page and image rules have
    // no target here.
    rules: {
      "@next/next/no-html-link-for-pages": "off",
      "@next/next/no-img-element": "off",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "next",
                "next/**",
                "@nextpress/db",
                "@nextpress/db/**",
                "**/apps/**",
              ],
              message:
                "Media UI primitives stay presentation-only: hosts own routing, data, authorization and localization.",
            },
          ],
        },
      ],
    },
  },
];

export default workspaceConfig;
