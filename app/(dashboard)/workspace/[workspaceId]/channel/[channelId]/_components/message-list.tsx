"use client";

import { useRef, useSyncExternalStore, type Ref } from "react";
import { MessageSquare, MessagesSquare, Pencil } from "lucide-react";

import type { ChatMessage } from "@/lib/schemas/dto";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { useCurrentAuthor } from "../../../../_components/current-author";
import { initialsFor } from "../../../../_components/user-nav";
import { isOptimisticMessage } from "./message-cache";
import { MessageContent } from "./message-content";
import { MessageEditor } from "./message-editor";
import { ReactionChips, ReactionPicker } from "./message-reactions";
import { useMessageEditing } from "./use-message-editing";
import { useToggleReaction } from "./use-toggle-reaction";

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

function EditedLabel({ date }: { date: Date }) {
  return (
    <Tooltip>
      {/* A button, so the tooltip can also be opened with the keyboard. */}
      <TooltipTrigger
        type="button"
        className="block w-fit cursor-default rounded-sm text-xs text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        (edited)
      </TooltipTrigger>
      {/* Only rendered while open, so never on the server. */}
      <TooltipContent>Edited {fullTime.format(date)}</TooltipContent>
    </Tooltip>
  );
}

/** What a row needs to let the author edit its message. */
type RowEditing = {
  /** Set while the row is in edit mode. */
  editor: { initialContent: string; autoFocus: boolean } | null;
  /** An edit is being saved: it can't be edited again until that settles. */
  isSaving: boolean;
  onStart: () => void;
  onCancel: () => void;
  onSave: (content: string) => void;
};

/** "1 reply", "2 replies". */
export function replyCountLabel(count: number) {
  return `${count} ${count === 1 ? "reply" : "replies"}`;
}

function startsGroup(message: ChatMessage, previous: ChatMessage | undefined) {
  if (!previous || previous.authorId !== message.authorId) return true;
  const gap = message.createdAt.getTime() - previous.createdAt.getTime();
  return gap < 0 || gap >= GROUP_WINDOW_MS;
}

function MessageRow({
  message,
  channelId,
  threadId,
  showHeader,
  editing,
  onOpenThread,
}: {
  message: ChatMessage;
  channelId: string;
  /** Set in a thread's panel: the top-level message of that thread. */
  threadId?: string;
  showHeader: boolean;
  /** Null for messages this user can't edit. */
  editing: RowEditing | null;
  /** Null for messages without a thread: replies and unsent ones. */
  onOpenThread: (() => void) | null;
}) {
  const isSending = isOptimisticMessage(message);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const reactButtonRef = useRef<HTMLButtonElement>(null);
  const toggleReaction = useToggleReaction(channelId, message.id, threadId);

  // The editor takes the focus with it when it closes; the button is back
  // once the row has rendered.
  function focusEditButton() {
    requestAnimationFrame(() =>
      editButtonRef.current?.focus({ preventScroll: true }),
    );
  }

  const actions = !isSending && !editing?.editor && (
    // Clicks pass through while it's invisible: it overlaps the row above.
    // Touch screens can't hover, so it's always shown there. It also stays
    // while its emoji picker is open.
    <div className="pointer-events-none absolute -top-3 right-4 z-10 flex rounded-md border bg-background opacity-0 shadow-xs group-hover:pointer-events-auto group-hover:opacity-100 has-focus-visible:pointer-events-auto has-focus-visible:opacity-100 has-aria-expanded:pointer-events-auto has-aria-expanded:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100">
      <ReactionPicker
        reactions={message.reactions}
        onToggle={toggleReaction}
        triggerRef={reactButtonRef}
      />
      {onOpenThread && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Reply in thread"
              onClick={onOpenThread}
              className="text-muted-foreground"
            >
              <MessageSquare aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Reply in thread</TooltipContent>
        </Tooltip>
      )}
      {editing && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={editButtonRef}
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Edit message"
              // Not `disabled`, which would drop the keyboard focus.
              aria-disabled={editing.isSaving}
              onClick={() => {
                if (!editing.isSaving) editing.onStart();
              }}
              className="text-muted-foreground aria-disabled:opacity-50"
            >
              <Pencil aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Edit message</TooltipContent>
        </Tooltip>
      )}
    </div>
  );

  const content = (
    <>
      {editing?.editor ? (
        <MessageEditor
          message={message}
          initialContent={editing.editor.initialContent}
          autoFocus={editing.editor.autoFocus}
          onCancel={() => {
            editing.onCancel();
            focusEditButton();
          }}
          onSave={(newContent) => {
            editing.onSave(newContent);
            focusEditButton();
          }}
        />
      ) : (
        <>
          {message.content !== "" && (
            <MessageContent content={message.content} />
          )}
          {message.editedAt && <EditedLabel date={message.editedAt} />}
        </>
      )}
      {message.imageUrl && (
        <MessageImage url={message.imageUrl} authorName={message.authorName} />
      )}
      {message.reactions.length > 0 && (
        <ReactionChips
          reactions={message.reactions}
          onToggle={toggleReaction}
          fallbackFocusRef={reactButtonRef}
        />
      )}
      {isSending && (
        <span className="text-xs text-muted-foreground">Sending…</span>
      )}
      {onOpenThread && message.replyCount > 0 && (
        <Button
          type="button"
          variant="link"
          size="xs"
          onClick={onOpenThread}
          className="flex px-0"
        >
          {replyCountLabel(message.replyCount)}
        </Button>
      )}
    </>
  );

  if (!showHeader) {
    return (
      <li
        className={cn(
          "group relative flex gap-3 rounded-md px-4 py-0.5 hover:bg-muted/50",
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
        {actions}
      </li>
    );
  }

  return (
    <li
      className={cn(
        "group relative mt-3 flex gap-3 rounded-md px-4 py-1 first:mt-0 hover:bg-muted/50",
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
      {actions}
    </li>
  );
}

export function MessageList({
  messages,
  channelId,
  channelName,
  threadId,
  label = `Messages in #${channelName}`,
  onOpenThread,
  listRef,
}: {
  /** Oldest first. */
  messages: ChatMessage[];
  channelId: string;
  channelName: string;
  /** Set in a thread's panel: the top-level message of that thread. */
  threadId?: string;
  /** Names the list for screen readers. */
  label?: string;
  /** Opens a message's thread. Left out where messages can't have one. */
  onOpenThread?: (messageId: string) => void;
  /** The list element; its children are the messages' rows, in order. */
  listRef?: Ref<HTMLOListElement>;
}) {
  const author = useCurrentAuthor();
  const edits = useMessageEditing(channelId, threadId);

  // Which messages get the button; the server checks the author again.
  function editingFor(message: ChatMessage): RowEditing | null {
    if (message.authorId !== author.id || isOptimisticMessage(message)) {
      return null;
    }
    const { id } = message;
    return {
      editor:
        edits.editing?.messageId === id
          ? {
              initialContent: edits.failedDrafts[id] ?? message.content,
              autoFocus: edits.editing.autoFocus,
            }
          : null,
      isSaving: edits.isSaving(id),
      onStart: () => edits.start(id),
      onCancel: () => edits.cancel(id),
      onSave: (content) => edits.save(id, content),
    };
  }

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
    <ol ref={listRef} aria-label={label} className="py-4">
      {messages.map((message, index) => (
        <MessageRow
          key={message.id}
          message={message}
          channelId={channelId}
          threadId={threadId}
          showHeader={startsGroup(message, messages[index - 1])}
          editing={editingFor(message)}
          onOpenThread={
            onOpenThread && !isOptimisticMessage(message)
              ? () => onOpenThread(message.id)
              : null
          }
        />
      ))}
    </ol>
  );
}
