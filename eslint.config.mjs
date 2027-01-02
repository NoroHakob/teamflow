import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Trunk VS Code extension output (not our code):
    ".trunk/**",
    // Prisma generated client:
    "generated/**",
    // Realtime server: its own package, with its own typecheck:
    "realtime/**",
  ]),
  // Data access goes through the oRPC procedures: they check the session, rate
  // limits and workspace, and return only DTO fields. Nothing else may touch
  // the database client or the generated Prisma code, not even for types.
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              // The alias or any relative path: @/lib/db, ../../lib/db, ./db.ts
              regex: String.raw`^(@|\.{1,2})/(.*/)?db(\.[cm]?[jt]s)?$`,
              message:
                "Only app/router/** may use the database. Call an oRPC procedure instead.",
            },
            {
              regex: String.raw`(^|/)generated/prisma(/|$)`,
              message:
                "Only app/router/** may use Prisma. Use the DTO types from @/lib/schemas/dto instead.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["app/router/**", "lib/db.ts", "prisma7.config.ts"],
    rules: { "no-restricted-imports": "off" },
  },
]);

export default eslintConfig;
