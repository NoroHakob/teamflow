import { ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";

import { router } from "@/app/router";

// /rpc is NOT in proxy.ts publicPaths: requests without a Kinde session are
// rejected before reaching here, and `authed` procedures re-check the session.
const handler = new RPCHandler(router, {
  interceptors: [
    onError((error, { request }) => {
      // Log only what is needed to debug: path, error type/code, message, stack.
      // Never the request headers/cookies, context or error.cause (may hold tokens).
      const path = request.url.pathname;
      if (error instanceof ORPCError) {
        console.error(`[rpc] ${path} -> ORPCError ${error.code} (${error.status}): ${error.message}`);
      } else if (error instanceof Error) {
        console.error(`[rpc] ${path} -> ${error.name}: ${error.message}\n${error.stack ?? ""}`);
      } else {
        console.error(`[rpc] ${path} -> non-Error thrown`);
      }
    }),
  ],
});

async function handleRequest(request: Request) {
  const { matched, response } = await handler.handle(request, {
    prefix: "/rpc",
    context: { headers: request.headers },
  });

  if (matched) return response;

  return new Response("Not found", { status: 404 });
}

export const HEAD = handleRequest;
export const GET = handleRequest;
export const POST = handleRequest;
export const PUT = handleRequest;
export const PATCH = handleRequest;
export const DELETE = handleRequest;
