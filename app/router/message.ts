import { ORPCError } from "@orpc/server";

import { db } from "@/lib/db";
import { createMessageSchema, listMessagesSchema } from "@/lib/schemas/message";

import { authed, type AuthedUser } from "./base";
import { isForeignKeyViolation, logDatabaseError } from "./db-errors";
import { securedMessage, securedRead } from "./middlewares/arcjet";
import { requireWorkspace } from "./middlewares/workspace";

export type ChatMessage = {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  authorAvatar: string | null;
  createdAt: Date;
};

/** How many of the newest messages message.list returns (paging comes later). */
const MESSAGE_PAGE_SIZE = 50;

const chatMessage = {
  id: true,
  content: true,
  authorId: true,
  authorName: true,
  authorEmail: true,
  authorAvatar: true,
  createdAt: true,
} as const;

// Same answer for "no such channel" and "another workspace's channel", so ids
// from other workspaces can't be probed.
function channelNotFound() {
  return new ORPCError("NOT_FOUND", { message: "Channel not found." });
}

/** Whether the channel exists and belongs to the session's workspace. */
async function isWorkspaceChannel(channelId: string, workspaceId: string) {
  const channel = await db.channel.findFirst({
    where: { id: channelId, workspaceId },
    select: { id: true },
  });
  return channel !== null;
}

/** What other members see for this author, frozen at send time. */
function authorSnapshot(user: AuthedUser) {
  const email = user.email ?? "";
  const fullName = [user.given_name, user.family_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return {
    authorId: user.id,
    authorName: fullName || email || "User",
    authorEmail: email,
    authorAvatar: user.picture,
  };
}

export const listMessages = authed
  .use(securedRead)
  .use(requireWorkspace)
  .input(listMessagesSchema)
  .handler(async ({ input, context }): Promise<ChatMessage[]> => {
    let found: boolean;
    let newestFirst: ChatMessage[];
    try {
      found = await isWorkspaceChannel(input.channelId, context.workspaceId);
      newestFirst = found
        ? await db.message.findMany({
            where: { channelId: input.channelId },
            // id breaks ties between messages created in the same millisecond.
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: MESSAGE_PAGE_SIZE,
            select: chatMessage,
          })
        : [];
    } catch (error) {
      logDatabaseError("message.list", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not load messages. Please try again later.",
      });
    }

    if (!found) throw channelNotFound();

    // Newest 50, shown oldest → newest.
    return newestFirst.reverse();
  });

export const createMessage = authed
  .use(securedMessage)
  .use(requireWorkspace)
  .input(createMessageSchema)
  .handler(async ({ input, context }): Promise<ChatMessage> => {
    let found: boolean;
    try {
      found = await isWorkspaceChannel(input.channelId, context.workspaceId);
    } catch (error) {
      logDatabaseError("message.create", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not send the message. Please try again later.",
      });
    }
    if (!found) throw channelNotFound();

    try {
      return await db.message.create({
        data: {
          content: input.content,
          channelId: input.channelId,
          // Author comes from the session, never from client input.
          ...authorSnapshot(context.user),
        },
        select: chatMessage,
      });
    } catch (error) {
      // The channel was deleted between the check and the insert.
      if (isForeignKeyViolation(error)) throw channelNotFound();
      logDatabaseError("message.create", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not send the message. Please try again later.",
      });
    }
  });

export const messageRouter = {
  list: listMessages,
  create: createMessage,
};
