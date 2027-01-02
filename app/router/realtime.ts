import { ORPCError } from "@orpc/server";

import { realtimeHost, signRealtimeToken } from "@/lib/realtime";
import { realtimeTokenSchema, type RealtimeToken } from "@/lib/schemas/realtime";

import { authed } from "./base";
import { authorSnapshot } from "./message";
import { securedRead } from "./middlewares/arcjet";
import { requireWorkspace } from "./middlewares/workspace";

// Takes no input: the room is always the session's workspace.
export const getRealtimeToken = authed
  .use(securedRead)
  .use(requireWorkspace)
  .output(realtimeTokenSchema)
  .handler(async ({ context }): Promise<RealtimeToken> => {
    const { user, workspaceId } = context;
    const host = realtimeHost();
    if (!host) return null;

    // The same name and picture as on the user's messages.
    const { authorName, authorAvatar } = authorSnapshot(user);
    let token: string | null;
    try {
      token = await signRealtimeToken({
        userId: user.id,
        workspaceId,
        name: authorName,
        avatar: authorAvatar,
      });
    } catch {
      console.error("[realtime.token] signing failed");
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not connect to realtime. Please try again later.",
      });
    }
    return token ? { token, host, room: workspaceId } : null;
  });

export const realtimeRouter = {
  token: getRealtimeToken,
};
