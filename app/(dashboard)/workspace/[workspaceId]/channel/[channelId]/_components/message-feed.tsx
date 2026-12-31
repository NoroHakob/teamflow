"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import type { UseInfiniteQueryResult } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import type { ChatMessage, ChatMessagePage } from "@/lib/schemas/dto";
import { Button } from "@/components/ui/button";

import { MessageComposer } from "./message-composer";
import { MessageList } from "./message-list";

/** Within this many pixels of the bottom counts as "at the bottom". */
const STICK_THRESHOLD_PX = 80;

/** Start loading older messages this far before the top comes into view. */
const LOAD_OLDER_MARGIN = "200px 0px 0px 0px";

function hasSameIds(a: ChatMessage[], b: ChatMessage[]) {
  return a.length === b.length && a.every(({ id }, i) => id === b[i].id);
}

/** A row, or the header, and where its top was in the scroll area. */
type Anchor = { row: Element; offset: number };

/** The first row, or the header above them, that is at least partly in view. */
function findAnchor(
  scroller: Element,
  list: Element | null,
  header: Element | null,
): Anchor | null {
  const { top } = scroller.getBoundingClientRect();
  // Otherwise a thread's parent would move when it changes height itself.
  const headerRect = header?.getBoundingClientRect();
  if (header && headerRect && headerRect.bottom > top) {
    return { row: header, offset: headerRect.top - top };
  }
  const rows = list?.children;
  if (!rows?.length) return null;
  // Binary search: this runs on every scroll event.
  let low = 0;
  let high = rows.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (rows[middle].getBoundingClientRect().bottom > top) high = middle;
    else low = middle + 1;
  }
  return {
    row: rows[low],
    offset: rows[low].getBoundingClientRect().top - top,
  };
}

/** Scrolls so that the anchor's row is back where it was. */
function restoreAnchor(scroller: Element, anchor: Anchor | null) {
  if (!anchor?.row.isConnected) return;
  const { top } = scroller.getBoundingClientRect();
  scroller.scrollTop +=
    anchor.row.getBoundingClientRect().top - top - anchor.offset;
}

/**
 * Messages with reverse infinite scroll and the composer below them: a
 * channel's top-level messages, or a thread's replies.
 */
export function MessageFeed({
  pages,
  fetchNextPage,
  hasNextPage,
  isFetching,
  isFetchingNextPage,
  isFetchNextPageError,
  channelId,
  channelName,
  parentId,
  header,
  beginning,
  onOpenThread,
}: Pick<
  UseInfiniteQueryResult,
  | "fetchNextPage"
  | "hasNextPage"
  | "isFetching"
  | "isFetchingNextPage"
  | "isFetchNextPageError"
> & {
  pages: ChatMessagePage[] | undefined;
  channelId: string;
  channelName: string;
  /** Set for a thread: the top-level message being replied to. */
  parentId?: string;
  /** Scrolls with the messages, above them. */
  header?: ReactNode;
  /** Shown above the oldest message once everything is loaded. */
  beginning?: ReactNode;
  onOpenThread?: (messageId: string) => void;
}) {
  // Pages are newest first, the messages in each oldest first. One flat list,
  // so messages are also grouped across page boundaries.
  const messages = useMemo(
    () => [...(pages ?? [])].reverse().flatMap(({ items }) => items),
    [pages],
  );
  const isEmpty = messages.length === 0;

  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  // Follow new messages only while the reader is at the bottom, so reading
  // older messages isn't interrupted. Starts true: open at the newest message.
  const stickToBottom = useRef(true);
  // The list as last laid out, to see how much the next render adds above.
  const before = useRef<{ scrollHeight: number; messages: ChatMessage[] }>({
    scrollHeight: 0,
    messages: [],
  });
  // Set by the first layout effect, once the list is scrolled to the bottom.
  const isPositioned = useRef(false);
  // Whether the sentinel is within LOAD_OLDER_MARGIN of the top, as last
  // reported by the armed observer. False while it isn't armed.
  const sentinelInRange = useRef(false);
  const lastScrollTop = useRef(0);
  // What the reader is looking at, to keep it in place when rows above it
  // change height.
  const anchor = useRef<Anchor | null>(null);

  // Not while any fetch runs: an older page waits for the newest messages, and
  // the observer is armed again only after that commit restored the position.
  // Not after an error either: that would retry forever.
  const canLoadOlder =
    hasNextPage && !isFetching && !isFetchingNextPage && !isFetchNextPageError;

  function loadOlder() {
    // Returns the running fetch instead of starting a second one.
    void fetchNextPage({ cancelRefetch: false });
  }

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX;

    // Scrolling up with the top already in range. The observer only reports
    // changes, so it stays silent when the range was entered before arming.
    // Our own scrolling (to the bottom, restoring after a prepend) goes down.
    const scrolledUp = el.scrollTop < lastScrollTop.current;
    lastScrollTop.current = el.scrollTop;
    anchor.current = findAnchor(el, listRef.current, headerRef.current);
    if (scrolledUp && sentinelInRange.current && canLoadOlder) loadOlder();
  }

  // Before paint, so the list never flashes at the top or jumps.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    } else if (!hasSameIds(before.current.messages, messages)) {
      // Keep the visible messages in place when the height above them changes:
      // an older page was added, or a refetch shifted the loaded window. New
      // messages below don't move anything, so their height is left out.
      const { scrollHeight, messages: oldMessages } = before.current;
      const lastMessageId = oldMessages.at(-1)?.id;
      const rows = listRef.current?.children;
      const oldLast =
        rows?.[messages.findIndex(({ id }) => id === lastMessageId)];
      const newLast = rows?.[messages.length - 1];
      if (oldLast && newLast) {
        const addedBelow =
          newLast.getBoundingClientRect().bottom -
          oldLast.getBoundingClientRect().bottom;
        el.scrollTop += el.scrollHeight - scrollHeight - addedBelow;
      }
    } else {
      // The same messages, but one may have changed height above the visible
      // ones: it was edited, or got its first reply or reaction.
      restoreAnchor(el, anchor.current);
      // Our own scrolling: not the user scrolling up to load older messages.
      lastScrollTop.current = el.scrollTop;
    }

    before.current = {
      scrollHeight: el.scrollHeight,
      messages,
    };
    anchor.current = findAnchor(el, listRef.current, headerRef.current);
    isPositioned.current = true;
  }, [messages]);

  // Rows also change height without new messages, e.g. when the window is
  // resized. Keep the measurement current, or the next page would jump. When
  // the width changes (the thread panel opens or closes beside the channel)
  // all rows wrap anew: stay at the bottom, or at the same message. Runs before
  // paint, so the move isn't visible.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        if (stickToBottom.current) el.scrollTop = el.scrollHeight;
        else restoreAnchor(el, anchor.current);
        lastScrollTop.current = el.scrollTop;
      }
      before.current.scrollHeight = el.scrollHeight;
      anchor.current = findAnchor(el, listRef.current, headerRef.current);
    });
    // The header, the sentinel and the list.
    for (const child of el.children) observer.observe(child);
    return () => observer.disconnect();
  }, [isEmpty]);

  // The thread's summary opens and closes above the scroll area, which moves
  // its top edge. Scroll by as much, so the messages stay where they are; at
  // the very top they move down instead, to keep the parent in view. Runs
  // before paint. The composer below doesn't move the top edge.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let { top } = el.getBoundingClientRect();
    const observer = new ResizeObserver(() => {
      const moved = el.getBoundingClientRect().top - top;
      if (moved === 0) return;
      top += moved;
      if (stickToBottom.current) {
        el.scrollTop = el.scrollHeight;
      } else if (lastScrollTop.current > 0) {
        // Not from el.scrollTop: the browser may have clamped it already.
        el.scrollTop = lastScrollTop.current + moved;
      }
      // Our own scrolling: not the user scrolling up to load older messages.
      lastScrollTop.current = el.scrollTop;
      anchor.current = findAnchor(el, listRef.current, headerRef.current);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Load older messages when the user scrolls the top into range. Armed in a
  // passive effect, so after the layout effect of the same commit has scrolled
  // to the bottom (on mount) or restored the position (after a prepend).
  //
  // The first report after arming is only the starting state, never a reason
  // to fetch: otherwise a sentinel still in range when a page lands would load
  // the next one right away, and so on through the whole channel. The one
  // exception is a list too short to scroll, which the user can't scroll up.
  useEffect(() => {
    const root = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !canLoadOlder || !isPositioned.current) return;

    let isFirstReport = true;
    const observer = new IntersectionObserver(
      (entries) => {
        const inRange = entries.at(-1)?.isIntersecting ?? false;
        const entered = !isFirstReport && inRange && !sentinelInRange.current;
        const canScroll = root.scrollHeight > root.clientHeight;
        isFirstReport = false;
        sentinelInRange.current = inRange;
        if (entered || (inRange && !canScroll)) {
          void fetchNextPage({ cancelRefetch: false });
        }
      },
      { root, rootMargin: LOAD_OLDER_MARGIN },
    );
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
      sentinelInRange.current = false;
    };
  }, [canLoadOlder, fetchNextPage]);

  return (
    <>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        // The browser's own scroll anchoring would adjust a second time.
        className="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]"
      >
        {header && <div ref={headerRef}>{header}</div>}
        {/* Fixed height, so the list doesn't move when the content changes.
            An empty channel has its own message in MessageList. */}
        {!isEmpty && (hasNextPage || beginning) && (
          <div
            ref={sentinelRef}
            className="flex h-12 items-center justify-center px-4 text-sm text-muted-foreground"
          >
            {isFetchingNextPage ? (
              <span role="status">
                <Loader2 aria-hidden className="size-4 animate-spin" />
                <span className="sr-only">Loading older messages</span>
              </span>
            ) : isFetchNextPageError ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void fetchNextPage()}
              >
                Couldn&apos;t load older messages. Try again
              </Button>
            ) : hasNextPage ? null : (
              beginning
            )}
          </div>
        )}
        {/* A thread without replies only shows its header. */}
        {!(isEmpty && parentId !== undefined) && (
          <MessageList
            messages={messages}
            channelId={channelId}
            channelName={channelName}
            threadId={parentId}
            label={parentId === undefined ? undefined : "Replies"}
            onOpenThread={onOpenThread}
            listRef={listRef}
          />
        )}
      </div>
      <MessageComposer
        channelId={channelId}
        channelName={channelName}
        parentId={parentId}
        // Always show your own message after sending it.
        onSent={() => {
          stickToBottom.current = true;
        }}
      />
    </>
  );
}
