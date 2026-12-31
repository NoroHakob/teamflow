import { aiRouter } from "./ai";
import { channelRouter } from "./channel";
import { memberRouter } from "./member";
import { messageRouter } from "./message";
import { workspaceRouter } from "./workspace";

// Root oRPC router. Lives under app/ but has no page/route file, so it is not
// a URL segment; it is served over HTTP only by app/rpc/[[...rest]]/route.ts.
export const router = {
  workspace: workspaceRouter,
  channel: channelRouter,
  member: memberRouter,
  message: messageRouter,
  ai: aiRouter,
};

export type AppRouter = typeof router;
