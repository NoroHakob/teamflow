"use client";

import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { toast } from "sonner";

import {
  richTextClassName,
  richTextExtensions,
} from "@/lib/rich-text-extensions";
import type { ChatMessage } from "@/lib/schemas/dto";
import { updateMessageSchema } from "@/lib/schemas/message";
import { toRichTextDoc } from "@/lib/schemas/rich-text";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

import { ComposerToolbar } from "./composer-toolbar";
import { submitOnEnter } from "./submit-on-enter";

/** Replaces a message's text while its author edits it. */
export function MessageEditor({
  message,
  initialContent,
  autoFocus,
  onSave,
  onCancel,
}: {
  message: ChatMessage;
  /** The message's content, or what failed to save before. */
  initialContent: string;
  autoFocus: boolean;
  onSave: (content: string) => void;
  onCancel: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const hasImage = message.imageUrl !== null;

  const editor = useEditor({
    // Created in the browser only, like the composer's.
    immediatelyRender: false,
    extensions: richTextExtensions,
    content: toRichTextDoc(initialContent),
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        "aria-label": "Edit message",
        "aria-multiline": "true",
        class: "min-h-10 px-3 py-2 outline-none",
      },
      handleKeyDown: submitOnEnter,
    },
  });

  // The editor is taller than the text it replaces: keep its buttons in view.
  useEffect(() => {
    if (editor && autoFocus) {
      formRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [editor, autoFocus]);

  const isEmpty =
    useEditorState({
      editor,
      selector: ({ editor }) => !editor?.state.doc.textContent.trim(),
    }) ?? true;
  const canSave = editor !== null && (!isEmpty || hasImage);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || editor.isDestroyed) return;

    const { doc } = editor.state;
    // Read live: Enter submits even while the Save button is disabled.
    if (doc.textContent.trim() === "" && !hasImage) return;

    // Nothing changed: don't mark the message as edited.
    const original = editor.schema.nodeFromJSON(toRichTextDoc(message.content));
    if (doc.eq(original)) {
      onCancel();
      return;
    }

    // The server validates again; checking here gives the specific message.
    const parsed = updateMessageSchema.safeParse({
      messageId: message.id,
      content: JSON.stringify(editor.getJSON()),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid message.");
      return;
    }
    onSave(parsed.data.content);
  }

  // On the form, so Escape also works from the toolbar and the buttons.
  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    // Escape that ends an IME composition must not discard the edit.
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    // Only the edit: the thread panel around it closes on Escape too.
    event.stopPropagation();
    onCancel();
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      className="my-1 rounded-xl border bg-background shadow-xs transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
    >
      <ComposerToolbar editor={editor} disabled={false} />
      <EditorContent
        editor={editor}
        className={cn(richTextClassName, "max-h-48 min-h-10 overflow-y-auto")}
      />
      <div className="flex justify-end gap-2 p-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={!canSave}>
          Save
        </Button>
      </div>
    </form>
  );
}
