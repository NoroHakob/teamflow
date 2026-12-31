"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ORPCError } from "@orpc/client";
import { useInfiniteQuery } from "@tanstack/react-query";
import { MessageSquareOff, Sparkles, X } from "lucide-react";

import { client, orpc } from "@/lib/orpc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { threadInput } from "./message-cache";
import { MessageFeed } from "./message-feed";
import { MessageList, replyCountLabel } from "./message-list";
import { ThreadSummary } from "./thread-summary";
import { useAIStream } from "./use-ai-stream";
import { closeThread, useThreadParam } from "./use-thread-param";

function isNotFound(error: unknown) {
  return error instanceof ORPCError && error.code === "NOT_FOUND";
}

function ThreadSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6 p-4">
      <span className="sr-only">Loading thread</span>
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex gap-3">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ThreadNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function ThreadContent({
  channelId,
  channelName,
  threadId,
}: {
  channelId: string;
  channelName: string;
  threadId: string;
}) {
  const {
    data,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useInfiniteQuery(
    orpc.message.thread.infiniteOptions({
      input: threadInput(threadId),
      initialPageParam: undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
      // Asking again won't bring a missing thread back.
      retry: (failureCount, error) => !isNotFound(error) && failureCount < 3,
    }),
  );

  // Also when a refetch finds that a loaded thread is gone. A failed older page
  // has its own message in the feed.
  if (isNotFound(error) && !isFetchNextPageError) {
    return (
      <ThreadNotice>
        <MessageSquareOff aria-hidden className="size-10" />
        <p>This thread is no longer available.</p>
      </ThreadNotice>
    );
  }

  if (!data) {
    if (!error) return <ThreadSkeleton />;
    return (
      <ThreadNotice>
        <p>Couldn&apos;t load the thread.</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          Try again
        </Button>
      </ThreadNotice>
    );
  }

  // Every page has the parent; the newest page is the first one fetched.
  const { parent } = data.pages[0];

  return (
    <MessageFeed
      pages={data.pages}
      fetchNextPage={fetchNextPage}
      hasNextPage={hasNextPage}
      isFetching={isFetching}
      isFetchingNextPage={isFetchingNextPage}
      isFetchNextPageError={isFetchNextPageError}
      channelId={channelId}
      channelName={channelName}
      parentId={threadId}
      header={
        <div>
          <MessageList
            messages={[parent]}
            channelId={channelId}
            channelName={channelName}
            threadId={threadId}
            label="Original message"
          />
          <div className="flex items-center gap-3 px-4 text-xs text-muted-foreground">
            <span>{replyCountLabel(parent.replyCount)}</span>
            <span aria-hidden className="h-px flex-1 bg-border" />
          </div>
        </div>
      }
    />
  );
}

function ThreadPanel({
  channelId,
  channelName,
  threadId,
  onClose,
}: {
  channelId: string;
  channelName: string;
  threadId: string;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const summary = useAIStream();

  function summarize() {
    void summary.start((signal) =>
      client.ai.summarizeThread({ messageId: threadId }, { signal }),
    );
  }

  function closeSummary() {
    summary.reset();
    // Its button is gone: keep the focus here, so Escape still closes the panel.
    panelRef.current?.focus({ preventScroll: true });
  }

  // Take the focus, so Escape closes the panel right away, and give it back on
  // close unless it has moved elsewhere by then.
  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      const { activeElement } = document;
      if (activeElement !== null && activeElement !== document.body) return;
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    // Escape that ends an IME composition must not close the panel.
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    // Already used, e.g. to close a tooltip. Not in the composer, though: its
    // editor marks every Escape as handled without doing anything with it.
    const inEditor =
      event.target instanceof HTMLElement && event.target.isContentEditable;
    if (event.defaultPrevented && !inEditor) return;
    event.preventDefault();
    onClose();
  }

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby="thread-title"
      onKeyDown={handleKeyDown}
      // Covers the channel on narrow screens, sits beside it on wide ones.
      className="absolute inset-0 z-20 flex min-w-0 flex-col border-l bg-background outline-none lg:static lg:w-[400px] lg:shrink-0"
    >
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4">
        <h2 id="thread-title" className="flex-1 font-semibold">
          Thread
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={summary.status === "streaming"}
          onClick={summarize}
          className="text-muted-foreground"
        >
          <Sparkles aria-hidden />
          Summarize
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close thread"
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </header>
      {summary.status !== "idle" && (
        <ThreadSummary
          status={summary.status}
          text={summary.text}
          onStop={summary.stop}
          onRegenerate={summarize}
          onClose={closeSummary}
        />
      )}
      <ThreadContent
        channelId={channelId}
        channelName={channelName}
        threadId={threadId}
      />
    </aside>
  );
}

/** The panel of the thread in the URL, if there is one. */
export function ChannelThread({
  channelId,
  channelName,
}: {
  channelId: string;
  channelName: string;
}) {
  const threadId = useThreadParam();
  if (threadId === null) return null;

  // Keyed so another thread starts with a fresh draft and scroll.
  return (
    <ThreadPanel
      key={`${channelId}:${threadId}`}
      channelId={channelId}
      channelName={channelName}
      threadId={threadId}
      onClose={closeThread}
    />
  );
}
