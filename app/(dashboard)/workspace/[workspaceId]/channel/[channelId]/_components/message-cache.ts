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

function hasMessage(page: ChatMessagePage, id: string) {
  return page.items.some((item) => item.id === id);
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
  return {
    ...data,
    pages: data.pages.map((page) =>
      hasMessage(page, temporaryId)
        ? {
            ...page,
            items: page.items.map((item) =>
              item.id === temporaryId ? saved : item,
            ),
          }
        : page,
    ),
  };
}
