// Typed by hand: the secrets aren't in wrangler.jsonc. Optional, because nothing
// guarantees they are set.
declare namespace Cloudflare {
  interface Env {
    WorkspaceRoom: DurableObjectNamespace<
      import("./workspace-room").WorkspaceRoom
    >;
    REALTIME_SECRET?: string;
    ALLOWED_ORIGINS?: string;
  }
}
