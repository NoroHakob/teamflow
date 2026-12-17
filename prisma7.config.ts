// Prisma CLI config (migrate, studio, generate). Prisma 7 does not load .env
// files itself, so load them the same way Next.js does (.env.local included).
import { loadEnvConfig } from "@next/env";
import { defineConfig } from "prisma/config";

loadEnvConfig(process.cwd());

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Migrations need a direct (non-pooled) connection. The app itself uses
    // the pooled DATABASE_URL through the Neon adapter in lib/db.ts.
    // Read lazily (not env()) so `prisma generate` works without a DB URL,
    // e.g. during `npm install` on CI.
    url: process.env.DIRECT_URL,
  },
});
