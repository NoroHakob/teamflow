import { z } from "zod";

// What the oRPC procedures return, and nothing else. Strict: a field missing
// from these schemas fails the call instead of leaking to the client. The
// types are derived from the schemas, so the two can't drift apart.
//
// These describe data that is already stored, so they check shape only. Input
// rules (lengths, formats) don't belong here: older rows may not meet them.

export const workspaceSchema = z.strictObject({
  /** Kinde org code. */
  id: z.string(),
  name: z.string(),
});

export type Workspace = z.infer<typeof workspaceSchema>;

export const workspaceListSchema = z.strictObject({
  workspaces: z.array(workspaceSchema),
  /** Org code of the session's current organization, else the first workspace. */
  currentWorkspace: z.string().nullable(),
});

export type WorkspaceList = z.infer<typeof workspaceListSchema>;

export const channelSummarySchema = z.strictObject({
  id: z.string(),
  name: z.string(),
});

export type ChannelSummary = z.infer<typeof channelSummarySchema>;

export const channelListSchema = z.strictObject({
  /** The session's current workspace (Kinde org code) these channels belong to. */
  workspaceId: z.string(),
  channels: z.array(channelSummarySchema),
});

export type ChannelList = z.infer<typeof channelListSchema>;

/** Everyone's reactions to a message with one emoji. */
export const messageReactionSchema = z.strictObject({
  emoji: z.string(),
  count: z.int(),
  /** Whether the session's user is one of them. */
  reactedByMe: z.boolean(),
});

export type MessageReaction = z.infer<typeof messageReactionSchema>;

export const chatMessageSchema = z.strictObject({
  id: z.string(),
  /** Serialized TipTap JSON; plain text in messages from before the editor; empty with only an image. */
  content: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  /** Empty when the author had no email, so not z.email(). */
  authorEmail: z.string(),
  authorAvatar: z.string().nullable(),
  /** Built on the server from the stored UploadThing key; never client input. */
  imageUrl: z.string().nullable(),
  /** When the author last edited the content; null if never. */
  editedAt: z.date().nullable(),
  /** Replies in the message's thread; always 0 for a reply. */
  replyCount: z.int(),
  /** One per emoji, the one used first comes first. */
  reactions: z.array(messageReactionSchema),
  createdAt: z.date(),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatMessagePageSchema = z.strictObject({
  /** Oldest first. */
  items: z.array(chatMessageSchema),
  /** Id of the oldest item when older messages exist: the next page's cursor. */
  nextCursor: z.string().nullable(),
});

export type ChatMessagePage = z.infer<typeof chatMessagePageSchema>;

/** A message's reactions after message.toggleReaction. */
export const messageReactionsSchema = z.strictObject({
  messageId: z.string(),
  reactions: z.array(messageReactionSchema),
});

export type MessageReactions = z.infer<typeof messageReactionsSchema>;

/** One page of a thread's replies, with the message they reply to. */
export const threadPageSchema = z.strictObject({
  parent: chatMessageSchema,
  ...chatMessagePageSchema.shape,
});

export type ThreadPage = z.infer<typeof threadPageSchema>;

export const memberSchema = z.strictObject({
  /** Kinde user id. */
  id: z.string(),
  name: z.string(),
  /** Empty when the user has no email in Kinde, so not z.email(). */
  email: z.string(),
  picture: z.string().nullable(),
});

export type Member = z.infer<typeof memberSchema>;

export const memberListSchema = z.strictObject({
  /** The session's current workspace (Kinde org code) these members belong to. */
  workspaceId: z.string(),
  members: z.array(memberSchema),
});

export type MemberList = z.infer<typeof memberListSchema>;
