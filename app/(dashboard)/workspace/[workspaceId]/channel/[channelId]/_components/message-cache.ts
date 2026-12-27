import { ORPCError } from "@orpc/client";
import type { InfiniteData } from "@tanstack/react-query";

import { orpc } from "@/lib/orpc";
import type { ChatMessage, ChatMessagePage } from "@/lib/schemas/dto";

// The channel's message.list infinite query and edits to its cached pages.
// pages[0] is the newest page (older pages are fetched after it); each page's
// items are oldest first, so the newest message is pages[0].items.at(-1).

export type MessageListData = InfiniteData<ChatMessagePage, string | undefined>;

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

function hasMessage(page: ChatMessagePage, id: string) {
  return page.items.some((item) => item.id === id);
}

export function findMessage(data: MessageListData | undefined, id: string) {
  return data?.pages.flatMap(({ items }) => items).find((m) => m.id === id);
}

/** Puts `replacement` in the place of the message with this id. */
function replaceInPlace(
  data: MessageListData,
  id: string,
  replacement: ChatMessage,
): MessageListData {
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

/** Swaps in a new version of a message; does nothing if it isn't loaded. */
export function withMessageUpdated(
  data: MessageListData | undefined,
  message: ChatMessage,
): MessageListData | undefined {
  return data && replaceInPlace(data, message.id, message);
}

/** Adds a message at the bottom of the list, i.e. the end of the newest page. */
export function withMessageAppended(
  data: MessageListData | undefined,
  message: ChatMessage,
): MessageListData | undefined {
  const [newest, ...older] = data?.pages ?? [];
  if (!data || !newest) return data;
  return {
    ...data,
    pages: [{ ...newest, items: [...newest.items, message] }, ...older],
  };
}

/** Removes a message; pages without it keep their identity. */
export function withMessageRemoved(
  data: MessageListData | undefined,
  id: string,
): MessageListData | undefined {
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
  data: MessageListData | undefined,
  temporaryId: string,
  saved: ChatMessage,
): MessageListData | undefined {
  if (!data) return data;
  if (data.pages.some((page) => hasMessage(page, saved.id))) {
    return withMessageRemoved(data, temporaryId);
  }
  if (!data.pages.some((page) => hasMessage(page, temporaryId))) {
    return withMessageAppended(data, saved);
  }
  return replaceInPlace(data, temporaryId, saved);
}
