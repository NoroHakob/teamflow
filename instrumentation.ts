// Runs once per server instance, before any request is handled.
// Registers the in-process oRPC client (globalThis.$client) so lib/orpc.ts
// picks it up on the server. See lib/orpc.server.ts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./lib/orpc.server");
  }
}
