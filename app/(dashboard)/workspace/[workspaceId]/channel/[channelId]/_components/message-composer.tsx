"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, SendHorizontal } from "lucide-react";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import { createMessageSchema, MESSAGE_MAX_LENGTH } from "@/lib/schemas/message";
import { Button } from "@/components/ui/button";

// Plain text for now; a TipTap editor will replace the textarea later.
export function MessageComposer({
  channelId,
  channelName,
  onSent,
}: {
  channelId: string;
  channelName: string;
  /** Called before the list refetches, e.g. to scroll to the new message. */
  onSent?: () => void;
}) {
  const [content, setContent] = useState("");
  const queryClient = useQueryClient();

  const sendMessage = useMutation(
    orpc.message.create.mutationOptions({
      onSuccess: async () => {
        setContent("");
        onSent?.();
        // Returned, so the mutation stays pending until the new message is
        // listed. A failed refetch doesn't throw; the message is saved anyway.
        await queryClient.invalidateQueries({
          queryKey: orpc.message.list.queryKey({ input: { channelId } }),
        });
      },
      onError: (error) => {
        // ORPCError messages are written for users (rate limit, not found…);
        // anything else gets a generic message. The typed text is kept.
        toast.error(
          error instanceof ORPCError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      },
    }),
  );

  const isPending = sendMessage.isPending;
  const canSend = content.trim().length > 0 && !isPending;

  function send() {
    if (isPending) return;
    const parsed = createMessageSchema.safeParse({ channelId, content });
    if (!parsed.success) {
      // Empty input never gets here (the button is disabled, Enter is ignored).
      const issue = parsed.error.issues[0];
      if (content.trim()) toast.error(issue?.message ?? "Invalid message.");
      return;
    }
    sendMessage.mutate(parsed.data);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter adds a line. Enter that confirms an IME
    // composition (e.g. Japanese input) must not send.
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      send();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="shrink-0 px-4 pb-4">
      <div className="flex items-end gap-2 rounded-xl border bg-background p-2 shadow-xs transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <label htmlFor="message-input" className="sr-only">
          Message #{channelName}
        </label>
        <textarea
          id="message-input"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message #${channelName}`}
          rows={1}
          maxLength={MESSAGE_MAX_LENGTH}
          // Read-only while sending: the text is cleared on success, so
          // anything typed meanwhile would be lost.
          readOnly={isPending}
          aria-busy={isPending}
          autoComplete="off"
          className="field-sizing-content max-h-48 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-5 outline-none placeholder:text-muted-foreground"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!canSend}
          aria-label="Send message"
          className="shrink-0"
        >
          {isPending ? (
            <Loader2 aria-hidden className="animate-spin" />
          ) : (
            <SendHorizontal aria-hidden />
          )}
        </Button>
      </div>
    </form>
  );
}
