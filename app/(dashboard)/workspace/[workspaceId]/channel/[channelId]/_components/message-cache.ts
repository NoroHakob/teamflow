import { ORPCError } from "@orpc/client";
import type {
  InfiniteData,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";

import { orpc } from "@/lib/orpc";
import type {
  ChatMessage,
  ChatMessagePage,
  MessageReaction,
  ThreadPage,
} from "@/lib/schemas/dto";

// The infinite queries that hold messages (a channel's message.list and each
// thread's message.thread) and edits to their cached pages. pages[0] is the newest page (older pages are fetched after it); each page's
// items are oldest first, so the newest message is pages[0].items.at(-1).

type MessagePage = ChatMessagePage | ThreadPage;

export type MessagePagesData = InfiniteData<MessagePage, string | undefined>;

const OPTIMISTIC_PREFIX = "optimistic-";

/** A temporary id; real ids are cuids, which never start with this. */
export function optimisticMessageId() {
  return `${OPTIMISTIC_PREFIX}${crypto.randomUUID()}`;
}

export function isOptimisticMessage({ id }: ChatMessage) {
  return id.startsWith(OPTIMISTIC_PREFIX);
}

/** The query's input per page: the cursor is the page param. */
export function messageListInput(channelId: string) {
  return (cursor: string | undefined) => ({ channelId, cursor });
}

/** Exact key of the channel's infinite query, as useInfiniteQuery builds it. */
export function messageListKey(channelId: string) {
  return orpc.message.list.infiniteKey<string | undefined>({
    input: messageListInput(channelId),
    initialPageParam: undefined,
  });
}

/** The thread query's input per page, like messageListInput. */
export function threadInput(messageId: string) {
  return (cursor: string | undefined) => ({ messageId, cursor });
}

/** Exact key of a thread's infinite query, by its top-level message. */
export function threadKey(messageId: string) {
  return orpc.message.thread.infiniteKey<string | undefined>({
    input: threadInput(messageId),
    initialPageParam: undefined,
  });
}

/**
 * Keys of the queries that can hold a message. A top-level message can be on
 * screen twice, in the channel and as its thread's parent, so both caches get
 * every change; the helpers below skip the one that doesn't have it. `threadId`
 * is the top-level message when this one is shown in its thread's panel.
 */
export function messageKeys(
  channelId: string,
  messageId: string,
  threadId?: string,
): QueryKey[] {
  return [messageListKey(channelId), threadKey(threadId ?? messageId)];
}

/** The cached pages under one of the two keys above. */
export function getMessagePages(queryClient: QueryClient, queryKey: QueryKey) {
  return queryClient.getQueryData<MessagePagesData>(queryKey);
}

/** Edits the cached pages under one of the keys; nothing if not loaded. */
export function setMessagePages(
  queryClient: QueryClient,
  queryKey: QueryKey,
  update: (data: MessagePagesData | undefined) => MessagePagesData | undefined,
) {
  queryClient.setQueryData<MessagePagesData>(queryKey, update);
}

/**
 * Stops fetches that would overwrite an optimistic edit when they land. A first
 * load is left running: there is nothing to overwrite yet, and cancelling it
 * would leave the query without data and without a fetch.
 */
export async function cancelMessageFetches(
  queryClient: QueryClient,
  queryKeys: QueryKey[],
) {
  await Promise.all(
    queryKeys
      .filter((queryKey) => getMessagePages(queryClient, queryKey))
      .map((queryKey) => queryClient.cancelQueries({ queryKey })),
  );
}

// These errors mean the message wasn't saved. Anything else (a network error,
// a 500) leaves it unknown, so the list is refetched after the rollback.
const NOT_SAVED_CODES = new Set([
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "TOO_MANY_REQUESTS",
]);

/** Whether the server certainly rejected a message.create or message.update. */
export function wasNotSaved(error: unknown) {
  return error instanceof ORPCError && NOT_SAVED_CODES.has(error.code);
}

function hasMessage(page: MessagePage, id: string) {
  return page.items.some((item) => item.id === id);
}

/** A message in the pages, or the thread's parent. */
export function findMessage(data: MessagePagesData | undefined, id: string) {
  return data?.pages
    .flatMap((page) =>
      "parent" in page ? [page.parent, ...page.items] : page.items,
    )
    .find((m) => m.id === id);
}

/** Puts `replacement` in the place of the message with this id. */
function replaceInPlace(
  data: MessagePagesData,
  id: string,
  replacement: ChatMessage,
): MessagePagesData {
  return {
    ...data,
    pages: data.pages.map((page) =>
      hasMessage(page, id)
        ? {
            ...page,
            items: page.items.map((item) =>
              item.id === id ? replacement : item,
            ),
          }
        : page,
    ),
  };
}

/** Changes a message, also as a thread's parent; nothing if it isn't loaded. */
export function withMessageUpdated(
  data: MessagePagesData | undefined,
  id: string,
  update: (message: ChatMessage) => ChatMessage,
): MessagePagesData | undefined {
  const current = findMessage(data, id);
  if (!data || !current) return data;
  const updated = update(current);
  const replaced = replaceInPlace(data, id, updated);
  return {
    ...replaced,
    pages: replaced.pages.map((page) =>
      "parent" in page && page.parent.id === id
        ? { ...page, parent: updated }
        : page,
    ),
  };
}

/** Adds to a message's reply count, e.g. -1 to undo an optimistic reply. */
export function withReplyCountChanged(
  data: MessagePagesData | undefined,
  id: string,
  change: number,
) {
  return withMessageUpdated(data, id, (message) => ({
    ...message,
    replyCount: Math.max(0, message.replyCount + change),
  }));
}

/** Adds the user's reaction with this emoji, or removes it if it's there. */
export function withReactionToggled(
  reactions: MessageReaction[],
  emoji: string,
): MessageReaction[] {
  const current = reactions.find((reaction) => reaction.emoji === emoji);
  if (!current) return [...reactions, { emoji, count: 1, reactedByMe: true }];

  const { reactedByMe } = current;
  const count = current.count + (reactedByMe ? -1 : 1);
  if (count <= 0) return reactions.filter((reaction) => reaction !== current);
  return reactions.map((reaction) =>
    reaction === current
      ? { emoji, count, reactedByMe: !reactedByMe }
      : reaction,
  );
}

/** Adds a message at the bottom of the list, i.e. the end of the newest page. */
export function withMessageAppended(
  data: MessagePagesData | undefined,
  message: ChatMessage,
): MessagePagesData | undefined {
  const [newest, ...older] = data?.pages ?? [];
  if (!data || !newest) return data;
  return {
    ...data,
    pages: [{ ...newest, items: [...newest.items, message] }, ...older],
  };
}

/** Removes a message; pages without it keep their identity. */
export function withMessageRemoved(
  data: MessagePagesData | undefined,
  id: string,
): MessagePagesData | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) =>
      hasMessage(page, id)
        ? { ...page, items: page.items.filter((item) => item.id !== id) }
        : page,
    ),
  };
}

/**
 * Puts the saved message where its temporary one is. If a refetch already
 * brought the saved one, the temporary one is just dropped; if the temporary
 * one is gone and the saved one isn't there, it's added at the bottom.
 */
export function withMessageReplaced(
  data: MessagePagesData | undefined,
  temporaryId: string,
  saved: ChatMessage,
): MessagePagesData | undefined {
  if (!data) return data;
  if (data.pages.some((page) => hasMessage(page, saved.id))) {
    return withMessageRemoved(data, temporaryId);
  }
  if (!data.pages.some((page) => hasMessage(page, temporaryId))) {
    return withMessageAppended(data, saved);
  }
  return replaceInPlace(data, temporaryId, saved);
}
