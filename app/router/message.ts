import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  chatMessagePageSchema,
  chatMessageSchema,
  threadPageSchema,
  type ChatMessage,
  type ChatMessagePage,
  type ThreadPage,
} from "@/lib/schemas/dto";
import {
  createMessageSchema,
  listMessagesSchema,
  threadSchema,
  updateMessageSchema,
} from "@/lib/schemas/message";

import { authed, type AuthedUser } from "./base";
import {
  isForeignKeyViolation,
  isRecordNotFound,
  logDatabaseError,
} from "./db-errors";
import { securedMessage, securedRead } from "./middlewares/arcjet";
import { requireWorkspace } from "./middlewares/workspace";
import { imageUrlFor, isOwnUploadedImage } from "./uploads";

const chatMessage = {
  id: true,
  content: true,
  authorId: true,
  authorName: true,
  authorEmail: true,
  authorAvatar: true,
  imageKey: true,
  editedAt: true,
  createdAt: true,
  _count: { select: { replies: true } },
} as const;

type MessageRow = Prisma.MessageGetPayload<{ select: typeof chatMessage }>;

/** The stored row as the DTO: the image key becomes its URL. */
function toChatMessage({
  imageKey,
  _count,
  ...message
}: MessageRow): ChatMessage {
  return {
    ...message,
    imageUrl: imageUrlFor(imageKey),
    // Replies have no replies of their own, so this is 0 for them.
    replyCount: _count.replies,
  };
}

// Same answer for "no such channel" and "another workspace's channel", so ids
// from other workspaces can't be probed.
function channelNotFound() {
  return new ORPCError("NOT_FOUND", { message: "Channel not found." });
}

// Likewise for messages: missing and another workspace's look the same.
function messageNotFound() {
  return new ORPCError("NOT_FOUND", { message: "Message not found." });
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

/**
 * One page of the messages in `scope` (a channel's top-level messages or a
 * thread's replies), or null if the cursor isn't one of them. The caller has
 * checked that the scope is in the session's workspace.
 */
async function findPage(
  scope: { channelId: string; parentId: null } | { parentId: string },
  { cursor, limit }: { cursor?: string; limit: number },
): Promise<ChatMessagePage | null> {
  let olderThanCursor: Prisma.MessageWhereInput = {};
  if (cursor !== undefined) {
    // With the scope: a cursor from another channel or thread counts as not
    // found.
    const from = await db.message.findFirst({
      where: { id: cursor, ...scope },
      select: { id: true, createdAt: true },
    });
    if (!from) return null;

    olderThanCursor = {
      // Implied by the OR below, but gives the index a range to start from.
      createdAt: { lte: from.createdAt },
      OR: [
        { createdAt: { lt: from.createdAt } },
        { createdAt: from.createdAt, id: { lt: from.id } },
      ],
    };
  }

  const newestFirst = await db.message.findMany({
    where: { ...scope, ...olderThanCursor },
    // id breaks ties between messages created in the same millisecond.
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    // One extra row tells whether older messages exist.
    take: limit + 1,
    select: chatMessage,
  });

  const items = newestFirst.slice(0, limit).reverse().map(toChatMessage);
  return {
    items,
    nextCursor: newestFirst.length > limit ? items[0].id : null,
  };
}

/** A page of top-level messages; null if the channel or cursor isn't found. */
async function findMessagePage(
  { channelId, cursor, limit }: z.output<typeof listMessagesSchema>,
  workspaceId: string,
): Promise<ChatMessagePage | null> {
  if (!(await isWorkspaceChannel(channelId, workspaceId))) return null;
  return findPage({ channelId, parentId: null }, { cursor, limit });
}

/**
 * A page of a thread; null if the cursor isn't found or the message is missing,
 * in another workspace or itself a reply.
 */
async function findThreadPage(
  { messageId, cursor, limit }: z.output<typeof threadSchema>,
  workspaceId: string,
): Promise<ThreadPage | null> {
  const parent = await db.message.findFirst({
    where: { id: messageId, parentId: null, channel: { workspaceId } },
    select: chatMessage,
  });
  if (!parent) return null;

  const page = await findPage({ parentId: messageId }, { cursor, limit });
  return page && { parent: toChatMessage(parent), ...page };
}

export const listMessages = authed
  .use(securedRead)
  .use(requireWorkspace)
  .input(listMessagesSchema)
  .output(chatMessagePageSchema)
  .handler(async ({ input, context }): Promise<ChatMessagePage> => {
    let page: ChatMessagePage | null;
    try {
      page = await findMessagePage(input, context.workspaceId);
    } catch (error) {
      logDatabaseError("message.list", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not load messages. Please try again later.",
      });
    }

    if (!page) throw channelNotFound();
    return page;
  });

export const getThread = authed
  .use(securedRead)
  .use(requireWorkspace)
  .input(threadSchema)
  .output(threadPageSchema)
  .handler(async ({ input, context }): Promise<ThreadPage> => {
    let page: ThreadPage | null;
    try {
      page = await findThreadPage(input, context.workspaceId);
    } catch (error) {
      logDatabaseError("message.thread", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not load the thread. Please try again later.",
      });
    }

    if (!page) throw messageNotFound();
    return page;
  });

export const createMessage = authed
  .use(securedMessage)
  .use(requireWorkspace)
  .input(createMessageSchema)
  .output(chatMessageSchema)
  .handler(async ({ input, context }): Promise<ChatMessage> => {
    let found: boolean;
    // The message replied to; undefined when this isn't a reply.
    let parent: { parentId: string | null } | null | undefined;
    let imageAllowed = true;
    try {
      found = await isWorkspaceChannel(input.channelId, context.workspaceId);
      if (found && input.parentId !== undefined) {
        parent = await db.message.findFirst({
          where: {
            id: input.parentId,
            channelId: input.channelId,
            channel: { workspaceId: context.workspaceId },
          },
          select: { parentId: true },
        });
      }
      // Only images this user uploaded through our route. One answer for a
      // key that doesn't exist and one someone else uploaded.
      if (found && input.imageKey !== undefined) {
        imageAllowed = await isOwnUploadedImage(
          input.imageKey,
          context.user.id,
        );
      }
    } catch (error) {
      logDatabaseError("message.create", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not send the message. Please try again later.",
      });
    }
    if (!found) throw channelNotFound();
    // Missing, in another channel or in another workspace: one answer.
    if (parent === null) throw messageNotFound();
    if (parent && parent.parentId !== null) {
      throw new ORPCError("BAD_REQUEST", {
        message: "You can only reply to a message, not to a reply.",
      });
    }
    if (!imageAllowed) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Image not found. Please upload it again.",
      });
    }

    try {
      const message = await db.message.create({
        data: {
          content: input.content,
          channelId: input.channelId,
          imageKey: input.imageKey ?? null,
          parentId: input.parentId ?? null,
          // Author comes from the session, never from client input.
          ...authorSnapshot(context.user),
        },
        select: chatMessage,
      });
      return toChatMessage(message);
    } catch (error) {
      // The channel or the parent was deleted between the check and the insert.
      if (isForeignKeyViolation(error)) {
        throw input.parentId === undefined
          ? channelNotFound()
          : messageNotFound();
      }
      logDatabaseError("message.create", error);
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not send the message. Please try again later.",
      });
    }
  });

export const updateMessage = authed
  .use(securedMessage)
  .use(requireWorkspace)
  .input(updateMessageSchema)
  .output(chatMessageSchema)
  .handler(async ({ input, context }): Promise<ChatMessage> => {
    const updateFailed = (error: unknown) => {
      logDatabaseError("message.update", error);
      return new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not save the message. Please try again later.",
      });
    };

    let existing: { authorId: string; imageKey: string | null } | null;
    try {
      existing = await db.message.findFirst({
        where: {
          id: input.messageId,
          channel: { workspaceId: context.workspaceId },
        },
        select: { authorId: true, imageKey: true },
      });
    } catch (error) {
      throw updateFailed(error);
    }

    if (!existing) throw messageNotFound();
    if (existing.authorId !== context.user.id) {
      throw new ORPCError("FORBIDDEN", {
        message: "You can only edit your own messages.",
      });
    }
    // Same rule as message.create: text, an image or both.
    if (input.content === "" && existing.imageKey === null) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Message can't be empty.",
      });
    }

    try {
      const message = await db.message.update({
        where: { id: input.messageId },
        data: { content: input.content, editedAt: new Date() },
        select: chatMessage,
      });
      return toChatMessage(message);
    } catch (error) {
      // The message was deleted between the check and the update.
      if (isRecordNotFound(error)) throw messageNotFound();
      throw updateFailed(error);
    }
  });

export const messageRouter = {
  list: listMessages,
  thread: getThread,
  create: createMessage,
  update: updateMessage,
};
