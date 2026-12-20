"use client";

import { useLayoutEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

import type { ChatMessage } from "@/app/router/message";
import { orpc } from "@/lib/orpc";

import { MessageComposer } from "./message-composer";
import { MessageList } from "./message-list";

/** Within this many pixels of the bottom counts as "at the bottom". */
const STICK_THRESHOLD_PX = 80;

export function ChannelMessages({
  channelId,
  channelName,
  initialMessages,
}: {
  channelId: string;
  channelName: string;
  /** Fetched by the server page; seeds the query so there's no loading state. */
  initialMessages: ChatMessage[];
}) {
  // The input puts channelId in the key, so each channel has its own entry
  // and the composer can invalidate exactly this one.
  const { data: messages = initialMessages } = useQuery(
    orpc.message.list.queryOptions({
      input: { channelId },
      initialData: initialMessages,
    }),
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  // Follow new messages only while the reader is at the bottom, so reading
  // older messages isn't interrupted. Starts true: open at the newest message.
  const stickToBottom = useRef(true);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX;
  }

  // Before paint, so the list never flashes at the top first.
  const lastMessageId = messages.at(-1)?.id;
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [lastMessageId]);

  return (
    <>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <MessageList messages={messages} channelName={channelName} />
      </div>
      <MessageComposer
        channelId={channelId}
        channelName={channelName}
        // Always show your own message after sending it.
        onSent={() => {
          stickToBottom.current = true;
        }}
      />
    </>
  );
}
