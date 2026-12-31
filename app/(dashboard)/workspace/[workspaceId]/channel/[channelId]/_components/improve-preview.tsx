"use client";

import { Loader2, Sparkles, Square } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { AIStreamState } from "./use-ai-stream";

/** The improved draft, to compare with the editor below before using it. */
export function ImprovePreview({
  status,
  text,
  onStop,
  onReplace,
  onDiscard,
}: AIStreamState & {
  onStop: () => void;
  onReplace: () => void;
  onDiscard: () => void;
}) {
  const isStreaming = status === "streaming";

  return (
    <section
      aria-label="Improved message"
      className="mx-3 mt-2 rounded-lg border bg-muted/40 p-2"
    >
      <h3 className="flex items-center gap-1.5 px-1 text-xs font-medium text-muted-foreground">
        <Sparkles aria-hidden className="size-3.5" />
        Improved message
      </h3>
      <div
        tabIndex={0}
        role="region"
        aria-label="Improved text"
        aria-live="polite"
        aria-busy={isStreaming}
        className="mt-1 max-h-40 overflow-y-auto px-1 text-sm leading-relaxed break-words whitespace-pre-wrap"
      >
        {text === "" ? (
          <span className="flex items-center gap-2 text-muted-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Improving…
          </span>
        ) : (
          text
        )}
      </div>
      <div className="mt-2 flex justify-end gap-1">
        {isStreaming && (
          <Button type="button" variant="ghost" size="xs" onClick={onStop}>
            <Square aria-hidden />
            Stop
          </Button>
        )}
        <Button type="button" variant="ghost" size="xs" onClick={onDiscard}>
          Discard
        </Button>
        <Button
          type="button"
          size="xs"
          // After an error the text is cut off: replacing would lose the rest
          // of the draft.
          disabled={isStreaming || status === "error"}
          onClick={onReplace}
        >
          Replace
        </Button>
      </div>
    </section>
  );
}
