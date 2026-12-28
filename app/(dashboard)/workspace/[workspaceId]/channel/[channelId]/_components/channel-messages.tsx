"use client";

import { useInfiniteQuery } from "@tanstack/react-query";

import type { ChatMessagePage } from "@/lib/schemas/dto";
import { orpc } from "@/lib/orpc";

import { messageListInput } from "./message-cache";
import { MessageFeed } from "./message-feed";
import { openThread } from "./use-thread-param";

export function ChannelMessages({
  channelId,
  channelName,
  initialPage,
}: {
  channelId: string;
  channelName: string;
  /** Fetched by the server page; seeds the query so there's no loading state. */
  initialPage: ChatMessagePage;
}) {
  // The input puts channelId in the key, so each channel has its own entry
  // and the composer can update exactly this one.
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useInfiniteQuery(
    orpc.message.list.infiniteOptions({
      input: messageListInput(channelId),
      initialPageParam: undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
      initialData: { pages: [initialPage], pageParams: [undefined] },
    }),
  );

  return (
    <MessageFeed
      pages={data?.pages}
      fetchNextPage={fetchNextPage}
      hasNextPage={hasNextPage}
      isFetching={isFetching}
      isFetchingNextPage={isFetchingNextPage}
      isFetchNextPageError={isFetchNextPageError}
      channelId={channelId}
      channelName={channelName}
      beginning={
        <p className="truncate">This is the very beginning of #{channelName}</p>
      }
      onOpenThread={openThread}
    />
  );
}
