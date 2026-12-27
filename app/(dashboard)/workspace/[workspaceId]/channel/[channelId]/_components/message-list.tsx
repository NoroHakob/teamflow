"use client";

import { useSyncExternalStore, type Ref } from "react";
import { MessagesSquare } from "lucide-react";

import type { ChatMessage } from "@/lib/schemas/dto";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import { initialsFor } from "../../../../_components/user-nav";
import { isOptimisticMessage } from "./message-cache";
import { MessageContent } from "./message-content";

/** Messages from one author this close together share a single header. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

// "21 Dec 2026, 14:44", in the viewer's own time zone.
const fullTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// "14:44", beside grouped messages.
const shortTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const subscribeNever = () => () => {};

// The server doesn't know the viewer's time zone, so times are left out of the
// server HTML and the hydration render, then filled in right after. Formatting
// them during SSR would show server time or cause a hydration mismatch.
function useIsClient() {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

function MessageTime({
  date,
  format,
  className,
}: {
  date: Date;
  format: Intl.DateTimeFormat;
  className?: string;
}) {
  const isClient = useIsClient();
  return (
    <time
      dateTime={date.toISOString()}
      title={isClient ? fullTime.format(date) : undefined}
      className={className}
    >
      {isClient ? format.format(date) : null}
    </time>
  );
}

// A fixed box, so the list doesn't shift while images load: that would break
// sticking to the bottom and keeping the position when older pages load.
function MessageImage({
  url,
  authorName,
}: {
  url: string;
  authorName: string;
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open image from ${authorName} in a new tab`}
      className="mt-1 block h-60 w-full max-w-80 overflow-hidden rounded-lg border bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- sizes are
          unknown and next.config.ts has no remotePatterns for UploadThing. */}
      <img
        src={url}
        alt={`Image from ${authorName}`}
        loading="lazy"
        decoding="async"
        className="size-full object-contain"
      />
    </a>
  );
}

function startsGroup(message: ChatMessage, previous: ChatMessage | undefined) {
  if (!previous || previous.authorId !== message.authorId) return true;
  const gap = message.createdAt.getTime() - previous.createdAt.getTime();
  return gap < 0 || gap >= GROUP_WINDOW_MS;
}

function MessageRow({
  message,
  showHeader,
}: {
  message: ChatMessage;
  showHeader: boolean;
}) {
  const isSending = isOptimisticMessage(message);
  const content = (
    <>
      {message.content !== "" && <MessageContent content={message.content} />}
      {message.imageUrl && (
        <MessageImage url={message.imageUrl} authorName={message.authorName} />
      )}
      {isSending && (
        <span className="text-xs text-muted-foreground">Sending…</span>
      )}
    </>
  );

  if (!showHeader) {
    return (
      <li
        className={cn(
          "group flex gap-3 rounded-md px-4 py-0.5 hover:bg-muted/50",
          isSending && "opacity-60",
        )}
      >
        <div className="flex w-9 shrink-0 justify-end pt-0.5">
          <MessageTime
            date={message.createdAt}
            format={shortTime}
            className="text-[0.65rem] leading-5 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          />
        </div>
        <div className="min-w-0 flex-1">
          {/* The visible author is on the group's first message. */}
          <span className="sr-only">{message.authorName}: </span>
          {content}
        </div>
      </li>
    );
  }

  return (
    <li
      className={cn(
        "group mt-3 flex gap-3 rounded-md px-4 py-1 first:mt-0 hover:bg-muted/50",
        isSending && "opacity-60",
      )}
    >
      <Avatar className="mt-0.5 size-9 rounded-lg after:rounded-lg">
        {message.authorAvatar && (
          <AvatarImage
            src={message.authorAvatar}
            alt=""
            className="rounded-lg"
          />
        )}
        <AvatarFallback
          aria-hidden
          className="rounded-lg bg-muted text-xs font-semibold"
        >
          {initialsFor(message.authorName)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-sm font-semibold">
            {message.authorName}
          </span>
          <MessageTime
            date={message.createdAt}
            format={fullTime}
            className="shrink-0 text-xs text-muted-foreground"
          />
        </div>
        {content}
      </div>
    </li>
  );
}

export function MessageList({
  messages,
  channelName,
  listRef,
}: {
  /** Oldest first. */
  messages: ChatMessage[];
  channelName: string;
  /** The list element; its children are the messages' rows, in order. */
  listRef?: Ref<HTMLOListElement>;
}) {
  if (messages.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
        <MessagesSquare aria-hidden className="size-10 text-muted-foreground" />
        <p className="font-medium">No messages yet</p>
        <p className="text-sm text-muted-foreground">
          This is the very beginning of #{channelName}.
        </p>
      </div>
    );
  }

  return (
    <ol
      ref={listRef}
      aria-label={`Messages in #${channelName}`}
      className="py-4"
    >
      {messages.map((message, index) => (
        <MessageRow
          key={message.id}
          message={message}
          showHeader={startsGroup(message, messages[index - 1])}
        />
      ))}
    </ol>
  );
}
