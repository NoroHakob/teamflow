import "server-only";

import { createRouterClient } from "@orpc/server";
import { headers } from "next/headers";

import { router } from "@/app/router";

// Server-side client: calls procedures in-process (no HTTP round trip).
// Middleware (incl. requireAuth) still runs on every call. Context is resolved
// per call, so each request gets its own headers/session.
globalThis.$client = createRouterClient(router, {
  context: async () => ({
    headers: await headers(),
  }),
});
