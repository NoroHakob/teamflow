import { channelRouter } from "./channel";
import { workspaceRouter } from "./workspace";

// Root oRPC router. Lives under app/ but has no page/route file, so it is not
// a URL segment; it is served over HTTP only by app/rpc/[[...rest]]/route.ts.
export const router = {
  workspace: workspaceRouter,
  channel: channelRouter,
};

export type AppRouter = typeof router;
