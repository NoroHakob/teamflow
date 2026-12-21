"use client";

import { useEffect, type FormEvent } from "react";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Placeholder } from "@tiptap/extensions";
import type { EditorView } from "@tiptap/pm/view";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Loader2, Paperclip, SendHorizontal } from "lucide-react";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import {
  richTextClassName,
  richTextExtensions,
} from "@/lib/rich-text-extensions";
import { createMessageSchema } from "@/lib/schemas/message";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { ComposerToolbar } from "./composer-toolbar";

function isInListItem({ state }: EditorView) {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "listItem") return true;
  }
  return false;
}

// Runs before TipTap's own key bindings; returning false leaves the key to them.
function handleKeyDown(view: EditorView, event: KeyboardEvent) {
  // Enter that confirms an IME composition (e.g. Japanese input) must not send.
  if (event.key !== "Enter" || event.isComposing) return false;

  // Mod+Enter always sends. Otherwise Shift+Enter is a line break, and Enter in
  // a list adds an item (or leaves the list from an empty one).
  const isMod = event.ctrlKey || event.metaKey;
  if (!isMod && (event.shiftKey || isInListItem(view))) return false;

  view.dom.closest("form")?.requestSubmit();
  return true;
}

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
  const queryClient = useQueryClient();

  const editor = useEditor({
    // Created in the browser only: the server has no DOM to render it into.
    immediatelyRender: false,
    extensions: [
      ...richTextExtensions,
      Placeholder.configure({ placeholder: `Message #${channelName}` }),
    ],
    editorProps: {
      attributes: {
        "aria-label": `Message #${channelName}`,
        "aria-multiline": "true",
        class: "min-h-10 px-3 py-2 outline-none",
      },
      handleKeyDown,
    },
  });

  const isEmpty =
    useEditorState({
      editor,
      selector: ({ editor }) => !editor?.state.doc.textContent.trim(),
    }) ?? true;

  const sendMessage = useMutation(
    orpc.message.create.mutationOptions({
      onSuccess: async () => {
        editor?.commands.clearContent();
        onSent?.();
        // Returned, so the mutation stays pending until the new message is
        // listed. A failed refetch doesn't throw; the message is saved anyway.
        await queryClient.invalidateQueries({
          // Matches the channel's infinite query, so all its loaded pages.
          queryKey: orpc.message.list.key({
            type: "infinite",
            input: { channelId },
          }),
        });
      },
      onError: (error) => {
        // ORPCError messages are written for users (rate limit, not found…);
        // anything else gets a generic message. The content is kept.
        toast.error(
          error instanceof ORPCError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      },
    }),
  );

  const isPending = sendMessage.isPending;

  // Locked while sending: the content is cleared on success, so anything typed
  // meanwhile would be lost. Locking drops the focus, so give it back after.
  useEffect(() => {
    if (!editor || editor.isEditable === !isPending) return;
    editor.setEditable(!isPending);
    if (!isPending) editor.commands.focus();
  }, [editor, isPending]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || isEmpty || isPending) return;

    // The server validates again; checking here gives the specific message.
    const parsed = createMessageSchema.safeParse({
      channelId,
      content: JSON.stringify(editor.getJSON()),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid message.");
      return;
    }
    sendMessage.mutate(parsed.data);
  }

  return (
    <form onSubmit={handleSubmit} className="shrink-0 px-4 pb-4">
      <div
        aria-busy={isPending}
        className="rounded-xl border bg-background shadow-xs transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
      >
        <ComposerToolbar editor={editor} disabled={isPending} />

        <EditorContent
          editor={editor}
          className={cn(
            richTextClassName,
            "max-h-48 min-h-10 overflow-y-auto",
            // The placeholder text is set by TipTap as a data attribute.
            "[&_.is-editor-empty]:before:pointer-events-none [&_.is-editor-empty]:before:float-left [&_.is-editor-empty]:before:h-0 [&_.is-editor-empty]:before:text-muted-foreground [&_.is-editor-empty]:before:content-[attr(data-placeholder)]",
          )}
        />

        <div className="flex items-center justify-between gap-2 p-2">
          <Tooltip>
            <TooltipTrigger asChild>
              {/* TODO: UploadThing. aria-disabled rather than disabled, which
                  would also block the hover and focus the tooltip needs. */}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-disabled
                className="cursor-not-allowed text-muted-foreground opacity-50"
              >
                <Paperclip aria-hidden />
                Attach
              </Button>
            </TooltipTrigger>
            <TooltipContent>Coming soon</TooltipContent>
          </Tooltip>

          <Button type="submit" size="sm" disabled={isEmpty || isPending}>
            {isPending ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <SendHorizontal aria-hidden />
            )}
            Send
          </Button>
        </div>
      </div>
    </form>
  );
}
