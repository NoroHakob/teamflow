"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Placeholder } from "@tiptap/extensions";
import type { EditorView } from "@tiptap/pm/view";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { ImagePlus, Loader2, SendHorizontal, X } from "lucide-react";
import { toast } from "sonner";

import { orpc } from "@/lib/orpc";
import {
  richTextClassName,
  richTextExtensions,
} from "@/lib/rich-text-extensions";
import {
  createMessageSchema,
  MESSAGE_IMAGE_MAX_BYTES,
  MESSAGE_IMAGE_TYPES,
} from "@/lib/schemas/message";
import { useUploadThing } from "@/lib/uploadthing";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { ComposerToolbar } from "./composer-toolbar";

/** The image picked for the next message. */
type Attachment = {
  /** Tells this attachment's upload apart from one removed before it ended. */
  id: number;
  /** Local object URL of the picked file, for the preview. */
  previewUrl: string;
  /** Set once uploaded and recorded on the server. */
  key: string | null;
};

const IMAGE_ACCEPT = MESSAGE_IMAGE_TYPES.join(",");

// Only codes our upload route or the size limit produce get their own text;
// other SDK messages may be technical.
function uploadErrorMessage(error: { code: string; message: string }) {
  if (error.code === "FORBIDDEN") return error.message;
  if (error.code === "TOO_LARGE") return "Images must be 4 MB or smaller.";
  return "Could not upload the image. Please try again.";
}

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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nextAttachmentId = useRef(0);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const { startUpload, isUploading } = useUploadThing("messageImage", {
    onUploadProgress: setUploadProgress,
  });

  // Free each preview's object URL once it's replaced or the composer unmounts.
  const previewUrl = attachment?.previewUrl;
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so picking the same file again still fires a change.
    event.target.value = "";
    if (!file) return;

    if (!(MESSAGE_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Only PNG, JPEG, WebP and GIF images can be attached.");
      return;
    }
    if (file.size > MESSAGE_IMAGE_MAX_BYTES) {
      toast.error("Images must be 4 MB or smaller.");
      return;
    }

    const id = ++nextAttachmentId.current;
    setUploadProgress(0);
    setAttachment({ id, previewUrl: URL.createObjectURL(file), key: null });

    // Only applies to the attachment still shown: it may have been removed or
    // replaced while uploading.
    try {
      const [uploaded] = (await startUpload([file])) ?? [];
      if (!uploaded) throw new Error("No file uploaded");
      setAttachment((current) =>
        current?.id === id ? { ...current, key: uploaded.key } : current,
      );
    } catch (error) {
      toast.error(
        error instanceof Error &&
          "code" in error &&
          typeof error.code === "string"
          ? uploadErrorMessage({ code: error.code, message: error.message })
          : "Could not upload the image. Please try again.",
      );
      setAttachment((current) => (current?.id === id ? null : current));
    }
  }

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
        setAttachment(null);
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
  const hasImage = attachment?.key != null;
  // An image still uploading has no key yet, so it can't be sent.
  const canSend =
    !isPending &&
    !isUploading &&
    attachment?.key !== null &&
    (!isEmpty || hasImage);

  // Locked while sending: the content is cleared on success, so anything typed
  // meanwhile would be lost. Locking drops the focus, so give it back after.
  useEffect(() => {
    if (!editor || editor.isEditable === !isPending) return;
    editor.setEditable(!isPending);
    if (!isPending) editor.commands.focus();
  }, [editor, isPending]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !canSend) return;

    // The server validates again; checking here gives the specific message.
    const parsed = createMessageSchema.safeParse({
      channelId,
      content: isEmpty ? "" : JSON.stringify(editor.getJSON()),
      imageKey: attachment?.key ?? undefined,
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

        {attachment && (
          <div className="px-3 pt-2">
            <div className="relative size-20">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local
                  object URL, which next/image can't load. */}
              <img
                src={attachment.previewUrl}
                alt="Image to send"
                className={cn(
                  "size-full rounded-lg border bg-muted object-cover",
                  attachment.key === null && "opacity-60",
                )}
              />
              {attachment.key === null && (
                <div
                  role="progressbar"
                  aria-label="Uploading image"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={uploadProgress}
                  className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-background/80"
                >
                  <div
                    className="h-full bg-primary transition-[width]"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Remove image"
                disabled={isPending}
                onClick={() => setAttachment(null)}
                className="absolute -top-2 -right-2 size-6 rounded-full border shadow-xs"
              >
                <X aria-hidden />
              </Button>
            </div>
          </div>
        )}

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
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending || isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="text-muted-foreground"
              >
                {isUploading ? (
                  <Loader2 aria-hidden className="animate-spin" />
                ) : (
                  <ImagePlus aria-hidden />
                )}
                Attach
              </Button>
            </TooltipTrigger>
            <TooltipContent>PNG, JPEG, WebP or GIF, up to 4 MB</TooltipContent>
          </Tooltip>
          <input
            ref={fileInputRef}
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
            tabIndex={-1}
            aria-hidden
          />

          <Button type="submit" size="sm" disabled={!canSend}>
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
