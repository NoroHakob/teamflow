"use client";

import {
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { SmilePlus } from "lucide-react";

import type { MessageReaction } from "@/lib/schemas/dto";
import {
  REACTION_EMOJIS,
  REACTION_NAMES,
  reactionEmojiSchema,
} from "@/lib/schemas/reaction";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** Same as grid-cols-6 below, for the up and down keys. */
const PICKER_COLUMNS = 6;

const KEY_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -PICKER_COLUMNS,
  ArrowDown: PICKER_COLUMNS,
};

function emojiName(emoji: string) {
  const known = reactionEmojiSchema.safeParse(emoji);
  return known.success ? REACTION_NAMES[known.data] : emoji;
}

/** Arrow keys, Home and End move between the emojis; Tab works as well. */
function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  const buttons = [...event.currentTarget.querySelectorAll("button")];
  const index = buttons.findIndex((b) => b === document.activeElement);
  if (index === -1) return;

  let next: number;
  if (event.key === "Home") next = 0;
  else if (event.key === "End") next = buttons.length - 1;
  else if (event.key in KEY_STEPS) next = index + KEY_STEPS[event.key];
  else return;

  event.preventDefault();
  buttons[next]?.focus();
}

// Focus given back after a mouse click would open the tooltip again.
function keepTooltipClosed(event: FocusEvent<HTMLButtonElement>) {
  if (!event.currentTarget.matches(":focus-visible")) event.preventDefault();
}

/** The "Add reaction" button and the emojis it opens. */
export function ReactionPicker({
  reactions,
  onToggle,
  triggerRef,
  fallbackFocusRef,
  className,
}: {
  reactions: MessageReaction[];
  onToggle: (emoji: string) => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  /** Gets the focus if this button is gone by the time the picker closes. */
  fallbackFocusRef?: RefObject<HTMLButtonElement | null>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ownRef = useRef<HTMLButtonElement>(null);
  const buttonRef = triggerRef ?? ownRef;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild onFocus={keepTooltipClosed}>
          <PopoverTrigger asChild>
            <Button
              ref={buttonRef}
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Add reaction"
              className={cn("text-muted-foreground", className)}
            >
              <SmilePlus aria-hidden />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Add reaction</TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end"
        aria-label="Add reaction"
        className="w-auto p-2"
        onCloseAutoFocus={(event) => {
          // Not the default, which may scroll the list to the button.
          event.preventDefault();
          const { activeElement } = document;
          // The focus has moved elsewhere: leave it there.
          if (activeElement !== null && activeElement !== document.body) return;
          (buttonRef.current ?? fallbackFocusRef?.current)?.focus({
            preventScroll: true,
          });
        }}
      >
        <div
          role="group"
          aria-label="Emojis"
          onKeyDown={moveFocus}
          className="grid grid-cols-6 gap-1"
        >
          {REACTION_EMOJIS.map((emoji) => (
            <Button
              key={emoji}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={REACTION_NAMES[emoji]}
              aria-pressed={reactions.some(
                (r) => r.emoji === emoji && r.reactedByMe,
              )}
              onClick={() => {
                setOpen(false);
                onToggle(emoji);
              }}
              className="text-lg aria-pressed:bg-primary/15"
            >
              <span aria-hidden>{emoji}</span>
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** A message's reactions, each a button that toggles the user's own. */
export function ReactionChips({
  reactions,
  onToggle,
  fallbackFocusRef,
}: {
  /** At least one. */
  reactions: MessageReaction[];
  onToggle: (emoji: string) => void;
  /** Gets the focus when the chip that has it disappears. */
  fallbackFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div
      role="group"
      aria-label="Reactions"
      className="mt-1 flex flex-wrap items-center gap-1"
    >
      {reactions.map(({ emoji, count, reactedByMe }) => {
        const total = `${count} ${count === 1 ? "reaction" : "reactions"}`;
        return (
          <Tooltip key={emoji}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="xs"
                aria-label={`${emojiName(emoji)}, ${total}`}
                aria-pressed={reactedByMe}
                onClick={() => {
                  // Removing the last reaction removes this button.
                  if (reactedByMe && count === 1) {
                    fallbackFocusRef.current?.focus({ preventScroll: true });
                  }
                  onToggle(emoji);
                }}
                className="rounded-full tabular-nums shadow-none aria-pressed:border-primary/50 aria-pressed:bg-primary/10 dark:aria-pressed:border-primary/50 dark:aria-pressed:bg-primary/20"
              >
                <span aria-hidden className="text-sm leading-none">
                  {emoji}
                </span>
                <span aria-hidden>{count}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {reactedByMe ? "You reacted" : total}
            </TooltipContent>
          </Tooltip>
        );
      })}
      <ReactionPicker
        reactions={reactions}
        onToggle={onToggle}
        fallbackFocusRef={fallbackFocusRef}
        className="rounded-full border-border"
      />
    </div>
  );
}
