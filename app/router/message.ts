import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  chatMessagePageSchema,
  chatMessageSchema,
  messageReactionsSchema,
  threadPageSchema,
  type ChatMessage,
  type ChatMessagePage,
  type MessageReaction,
  type MessageReactions,
  type ThreadPage,
} from "@/lib/schemas/dto";
import {
  createMessageSchema,
  listMessagesSchema,
  threadSchema,
  updateMessageSchema,
} from "@/lib/schemas/message";
import { toggleReactionSchema } from "@/lib/schemas/reaction";

import { authed, type AuthedUser } from "./base";
import {
  isForeignKeyViolation,
  isRecordNotFound,
  isUniqueViolation,
  logDatabaseError,
} from "./db-errors";
import {
  securedMessage,
  securedReaction,
  securedRead,
} from "./middlewares/arcjet";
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
function toChatMessage(
  { imageKey, _count, ...message }: MessageRow,
  reactions: MessageReaction[],
): ChatMessage {
  return {
    ...message,
    imageUrl: imageUrlFor(imageKey),
    // Replies have no replies of their own, so this is 0 for them.
    replyCount: _count.replies,
    reactions,
  };
}

/**
 * The reactions to each of these messages, by message id; messages without any
 * are left out. One query for all of them, grouped by the database.
 */
async function findReactions(messageIds: string[], userId: string) {
  const byMessage = new Map<string, MessageReaction[]>();
  if (messageIds.length === 0) return byMessage;

  // Raw because groupBy can't also tell whether the user is in each group.
  // The values are sent as parameters, not as part of the SQL.
  const groups = await db.$queryRaw<
    (MessageReaction & { messageId: string })[]
  >`
    SELECT
      "messageId",
      "emoji",
      COUNT(*)::int AS "count",
      BOOL_OR("userId" = ${userId}) AS "reactedByMe"
    FROM "Reaction"
    WHERE "messageId" IN (${Prisma.join(messageIds)})
    GROUP BY "messageId", "emoji"
    ORDER BY MIN("createdAt"), "emoji"
  `;
  for (const { messageId, ...reaction } of groups) {
    const reactions = byMessage.get(messageId);
    if (reactions) reactions.push(reaction);
    else byMessage.set(messageId, [reaction]);
  }
  return byMessage;
}

/** The stored rows as DTOs, with their reactions as `userId` sees them. */
async function toChatMessages(rows: MessageRow[], userId: string) {
  const reactions = await findReactions(
    rows.map(({ id }) => id),
    userId,
  );
  return rows.map((row) => toChatMessage(row, reactions.get(row.id) ?? []));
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
export function authorSnapshot(user: AuthedUser) {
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
 * One page of the rows, oldest first, of the messages in `scope` (a channel's top-level messages or a
 * thread's replies), or null if the cursor isn't one of them. The caller has
 * checked that the scope is in the session's workspace.
 */
async function findPage(
  scope: { channelId: string; parentId: null } | { parentId: string },
  { cursor, limit }: { cursor?: string; limit: number },
): Promise<{ rows: MessageRow[]; nextCursor: string | null } | null> {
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

  const rows = newestFirst.slice(0, limit).reverse();
  return {
    rows,
    nextCursor: newestFirst.length > limit ? rows[0].id : null,
  };
}

/** A page of top-level messages; null if the channel or cursor isn't found. */
async function findMessagePage(
  { channelId, cursor, limit }: z.output<typeof listMessagesSchema>,
  workspaceId: string,
  userId: string,
): Promise<ChatMessagePage | null> {
  if (!(await isWorkspaceChannel(channelId, workspaceId))) return null;
  const page = await findPage({ channelId, parentId: null }, { cursor, limit });
  if (!page) return null;
  return {
    items: await toChatMessages(page.rows, userId),
    nextCursor: page.nextCursor,
  };
}

/**
 * A page of a thread; null if the cursor isn't found or the message is missing,
 * in another workspace or itself a reply.
 */
async function findThreadPage(
  { messageId, cursor, limit }: z.output<typeof threadSchema>,
  workspaceId: string,
  userId: string,
): Promise<ThreadPage | null> {
  const parent = await db.message.findFirst({
    where: { id: messageId, parentId: null, channel: { workspaceId } },
    select: chatMessage,
  });
  if (!parent) return null;

  const page = await findPage({ parentId: messageId }, { cursor, limit });
  if (!page) return null;
  const [parentMessage, ...items] = await toChatMessages(
    [parent, ...page.rows],
    userId,
  );
  return { parent: parentMessage, items, nextCursor: page.nextCursor };
}

export const listMessages = authed
  .use(securedRead)
  .use(requireWorkspace)
  .input(listMessagesSchema)
  .output(chatMessagePageSchema)
  .handler(async ({ input, context }): Promise<ChatMessagePage> => {
    let page: ChatMessagePage | null;
    try {
      page = await findMessagePage(
        input,
        context.workspaceId,
        context.user.id,
      );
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
      page = await findThreadPage(
        input,
        context.workspaceId,
        context.user.id,
      );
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
      // Nobody can have reacted to it yet.
      return toChatMessage(message, []);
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
      // Before the update: if this fails, nothing has been saved yet.
      const reactions = await findReactions([input.messageId], context.user.id);
      const message = await db.message.update({
        where: { id: input.messageId },
        data: { content: input.content, editedAt: new Date() },
        select: chatMessage,
      });
      return toChatMessage(message, reactions.get(message.id) ?? []);
    } catch (error) {
      // The message was deleted between the check and the update.
      if (isRecordNotFound(error)) throw messageNotFound();
      throw updateFailed(error);
    }
  });

export const toggleReaction = authed
  .use(securedReaction)
  .use(requireWorkspace)
  .input(toggleReactionSchema)
  .output(messageReactionsSchema)
  .handler(async ({ input, context }): Promise<MessageReactions> => {
    const { messageId, emoji } = input;
    const userId = context.user.id;
    const toggleFailed = (error: unknown) => {
      logDatabaseError("message.toggleReaction", error);
      return new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not save the reaction. Please try again later.",
      });
    };

    // The message, with this user's reaction if there is one.
    let message: { reactions: { id: string }[] } | null;
    try {
      message = await db.message.findFirst({
        where: {
          id: messageId,
          channel: { workspaceId: context.workspaceId },
        },
        select: {
          reactions: { where: { userId, emoji }, select: { id: true } },
        },
      });
    } catch (error) {
      throw toggleFailed(error);
    }
    if (!message) throw messageNotFound();

    const [existing] = message.reactions;
    try {
      if (existing) {
        await db.reaction.delete({
          where: { id: existing.id },
          select: { id: true },
        });
      } else {
        await db.reaction.create({
          data: { messageId, userId, emoji },
          select: { id: true },
        });
      }
    } catch (error) {
      // The message was deleted between the check and the insert.
      if (isForeignKeyViolation(error)) throw messageNotFound();
      // A request at the same time, e.g. from another tab, has already done
      // it: the reaction is as this one wanted it.
      const alreadyDone = existing
        ? isRecordNotFound(error)
        : isUniqueViolation(error);
      if (!alreadyDone) throw toggleFailed(error);
    }

    try {
      const reactions = await findReactions([messageId], userId);
      return { messageId, reactions: reactions.get(messageId) ?? [] };
    } catch (error) {
      throw toggleFailed(error);
    }
  });

export const messageRouter = {
  list: listMessages,
  thread: getThread,
  create: createMessage,
  update: updateMessage,
  toggleReaction,
};
