"use client";

import { Loader2, RotateCcw, Sparkles, Square, X } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { AIStreamState } from "./use-ai-stream";

/** The AI summary of a thread, above its messages. */
export function ThreadSummary({
  status,
  text,
  onStop,
  onRegenerate,
  onClose,
}: AIStreamState & {
  onStop: () => void;
  onRegenerate: () => void;
  onClose: () => void;
}) {
  const isStreaming = status === "streaming";

  return (
    <section
      aria-label="Thread summary"
      className="shrink-0 border-b bg-muted/40 px-4 py-3"
    >
      <div className="flex items-center gap-1">
        <h3 className="flex flex-1 items-center gap-1.5 text-sm font-medium">
          <Sparkles aria-hidden className="size-4" />
          Summary
        </h3>
        {/* One button for both, so it keeps the focus when it changes. */}
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={isStreaming ? onStop : onRegenerate}
        >
          {isStreaming ? <Square aria-hidden /> : <RotateCcw aria-hidden />}
          {isStreaming ? "Stop" : "Regenerate"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Close summary"
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </div>
      {/* Fixed height: the messages below don't move while text streams in. */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Summary text"
        aria-live="polite"
        aria-busy={isStreaming}
        className="mt-2 h-36 overflow-y-auto text-sm leading-relaxed break-words whitespace-pre-wrap"
      >
        {text === "" ? (
          <span className="flex items-center gap-2 text-muted-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Summarizing…
          </span>
        ) : (
          text
        )}
      </div>
    </section>
  );
}
