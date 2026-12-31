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
import {
  EditorContent,
  useEditor,
  useEditorState,
  type JSONContent,
} from "@tiptap/react";
import { ImagePlus, Loader2, SendHorizontal, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { client, orpc } from "@/lib/orpc";
import {
  richTextClassName,
  richTextExtensions,
} from "@/lib/rich-text-extensions";
import { improveMessageSchema } from "@/lib/schemas/ai";
import {
  createMessageSchema,
  MESSAGE_IMAGE_MAX_BYTES,
  MESSAGE_IMAGE_TYPES,
} from "@/lib/schemas/message";
import { markedTextToRichText } from "@/lib/schemas/rich-text";
import { useUploadThing } from "@/lib/uploadthing";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { useCurrentAuthor } from "../../../../_components/current-author";
import { ComposerToolbar } from "./composer-toolbar";
import { ImprovePreview } from "./improve-preview";
import {
  cancelMessageFetches,
  getMessagePages,
  messageListKey,
  optimisticMessageId,
  setMessagePages,
  threadKey,
  wasNotSaved,
  withMessageAppended,
  withMessageRemoved,
  withMessageReplaced,
  withReplyCountChanged,
  type MessagePagesData,
} from "./message-cache";
import { submitOnEnter } from "./submit-on-enter";
import { useAIStream } from "./use-ai-stream";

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

/** What a send needs besides its input: to show it now and to undo it. */
type Draft = {
  optimisticId: string;
  /** The editor's document, put back if sending fails; null without text. */
  editorContent: JSONContent | null;
  /** The sent image; its preview URL is freed once the real message shows. */
  attachment: Attachment | null;
};

type SendContext = {
  optimisticId: string;
  /** The cache before this send, and right after its optimistic message. */
  previous: MessagePagesData | undefined;
  optimistic: MessagePagesData | undefined;
};

/** Kept long enough for the saved message to render in its place. */
const PREVIEW_RELEASE_DELAY_MS = 1000;

export function MessageComposer({
  channelId,
  channelName,
  parentId,
  onSent,
}: {
  channelId: string;
  channelName: string;
  /** Send replies to this top-level message instead of channel messages. */
  parentId?: string;
  /** Called as the optimistic message is added, e.g. to scroll to it. */
  onSent?: () => void;
}) {
  const queryClient = useQueryClient();
  // The list this composer sends to.
  const queryKey =
    parentId === undefined ? messageListKey(channelId) : threadKey(parentId);
  const label =
    parentId === undefined ? `Message #${channelName}` : "Reply in thread";
  const author = useCurrentAuthor();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nextAttachmentId = useRef(0);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  // The same, readable at once: two submits in a row must not both send it.
  const attachmentRef = useRef<Attachment | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  // Each input object passed to mutate(), with what onMutate & co. need.
  const drafts = useRef(new WeakMap<object, Draft>());
  // Preview URLs this composer still owns: freed when removed or on unmount.
  // A sent image's URL moves to its draft and is freed after it's replaced.
  const ownedPreviews = useRef(new Set<string>());
  const isMounted = useRef(false);

  const { startUpload, isUploading } = useUploadThing("messageImage", {
    onUploadProgress: setUploadProgress,
  });

  useEffect(() => {
    const previews = ownedPreviews.current;
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      previews.forEach((url) => URL.revokeObjectURL(url));
      previews.clear();
    };
  }, []);

  function commitAttachment(next: Attachment | null) {
    attachmentRef.current = next;
    setAttachment(next);
  }

  function releasePreview(url: string) {
    ownedPreviews.current.delete(url);
    URL.revokeObjectURL(url);
  }

  function removeAttachment() {
    const current = attachmentRef.current;
    if (current) releasePreview(current.previewUrl);
    commitAttachment(null);
  }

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

    removeAttachment();
    const id = ++nextAttachmentId.current;
    const previewUrl = URL.createObjectURL(file);
    ownedPreviews.current.add(previewUrl);
    setUploadProgress(0);
    commitAttachment({ id, previewUrl, key: null });

    // Only applies to the attachment still shown: it may have been removed or
    // replaced while uploading.
    try {
      const [uploaded] = (await startUpload([file])) ?? [];
      if (!uploaded) throw new Error("No file uploaded");
      const current = attachmentRef.current;
      if (current?.id === id)
        commitAttachment({ ...current, key: uploaded.key });
    } catch (error) {
      toast.error(
        error instanceof Error &&
          "code" in error &&
          typeof error.code === "string"
          ? uploadErrorMessage({ code: error.code, message: error.message })
          : "Could not upload the image. Please try again.",
      );
      if (attachmentRef.current?.id === id) removeAttachment();
    }
  }

  const editor = useEditor({
    // Created in the browser only: the server has no DOM to render it into.
    immediatelyRender: false,
    extensions: [
      ...richTextExtensions,
      Placeholder.configure({
        placeholder: parentId === undefined ? label : "Reply…",
      }),
    ],
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        class: "min-h-10 px-3 py-2 outline-none",
      },
      handleKeyDown: submitOnEnter,
    },
  });

  const isEmpty =
    useEditorState({
      editor,
      selector: ({ editor }) => !editor?.state.doc.textContent.trim(),
    }) ?? true;

  const improved = useAIStream();

  function improveDraft() {
    if (!editor) return;
    // The server validates again; checking here gives the specific message.
    const parsed = improveMessageSchema.safeParse({
      content: JSON.stringify(editor.getJSON()),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid message.");
      return;
    }
    void improved.start((signal) =>
      client.ai.improveMessage(parsed.data, { signal }),
    );
  }

  /** One editor transaction, so a single undo brings the draft back. */
  function replaceDraft() {
    editor
      ?.chain()
      .setContent(markedTextToRichText(improved.text))
      .focus("end")
      .run();
    improved.reset();
  }

  /** Puts a failed message back without overwriting anything typed since. */
  function restoreDraft({ editorContent, attachment: image }: Draft) {
    if (editorContent && editor && !editor.isDestroyed) {
      if (editor.isEmpty) {
        editor.commands.setContent(editorContent);
      } else {
        editor.commands.insertContentAt(0, editorContent.content ?? []);
      }
    }
    if (!image) return;
    if (isMounted.current && attachmentRef.current === null) {
      ownedPreviews.current.add(image.previewUrl);
      commitAttachment(image);
    } else {
      // Another image is attached now, or the composer is gone.
      URL.revokeObjectURL(image.previewUrl);
    }
  }

  /** The list's data with the reply count changed, if it's a thread's. */
  function withParentCount(data: MessagePagesData | undefined, change: number) {
    return parentId === undefined
      ? data
      : withReplyCountChanged(data, parentId, change);
  }

  /** The same for the parent message in the channel's list. */
  function changeCountInChannel(change: number) {
    if (parentId === undefined) return;
    setMessagePages(queryClient, messageListKey(channelId), (data) =>
      withReplyCountChanged(data, parentId, change),
    );
  }

  const sendMessage = useMutation(
    // The callbacks read refs, but TanStack Query only calls them outside
    // render (when a send starts and settles), which this rule can't tell.
    // eslint-disable-next-line react-hooks/refs
    orpc.message.create.mutationOptions({
      // One at a time per channel or thread, in the order sent, so the server saves them
      // in the order shown. Each optimistic message still appears at once:
      // onMutate runs before a queued mutation waits for its turn.
      scope: {
        id:
          parentId === undefined
            ? `message.create:${channelId}`
            : `message.create:${channelId}:${parentId}`,
      },
      onMutate: async (input): Promise<SendContext> => {
        const draft = drafts.current.get(input);
        const optimisticId = draft?.optimisticId ?? optimisticMessageId();

        // A fetch landing after this would overwrite the optimistic message,
        // or the reply count in the channel.
        await cancelMessageFetches(
          queryClient,
          parentId === undefined
            ? [queryKey]
            : [queryKey, messageListKey(channelId)],
        );
        const previous = getMessagePages(queryClient, queryKey);
        const withOptimistic = withMessageAppended(previous, {
          id: optimisticId,
          content: input.content,
          authorId: author.id,
          authorName: author.name,
          // Not shown in the list; the saved message brings the real one.
          authorEmail: "",
          authorAvatar: author.avatar,
          imageUrl: draft?.attachment?.previewUrl ?? null,
          editedAt: null,
          replyCount: 0,
          reactions: [],
          createdAt: new Date(),
        });
        onSent?.();
        setMessagePages(queryClient, queryKey, () =>
          withParentCount(withOptimistic, 1),
        );
        changeCountInChannel(1);
        // Read back: structural sharing may store a different object, and
        // onError compares with exactly what the cache holds.
        const optimistic = getMessagePages(queryClient, queryKey);
        return { optimisticId, previous, optimistic };
      },
      onSuccess: (message, input, context) => {
        // Only this message changes: no refetch of the loaded pages.
        setMessagePages(queryClient, queryKey, (data) =>
          withMessageReplaced(data, context.optimisticId, message),
        );
        const previewUrl = drafts.current.get(input)?.attachment?.previewUrl;
        if (previewUrl) {
          setTimeout(
            () => URL.revokeObjectURL(previewUrl),
            PREVIEW_RELEASE_DELAY_MS,
          );
        }
      },
      onError: (error, input, context) => {
        if (context) {
          // The snapshot, if nothing else changed the list since; otherwise
          // only this message comes out, keeping other sends and new pages.
          if (getMessagePages(queryClient, queryKey) === context.optimistic) {
            setMessagePages(queryClient, queryKey, () => context.previous);
          } else {
            setMessagePages(queryClient, queryKey, (data) =>
              withParentCount(
                withMessageRemoved(data, context.optimisticId),
                -1,
              ),
            );
          }
          changeCountInChannel(-1);
        }

        const draft = drafts.current.get(input);
        if (draft) restoreDraft(draft);

        if (!wasNotSaved(error)) {
          void queryClient.invalidateQueries({ queryKey });
          if (parentId !== undefined) {
            void queryClient.invalidateQueries({
              queryKey: messageListKey(channelId),
            });
          }
        }

        // ORPCError messages are written for users (rate limit, not found…);
        // anything else gets a generic message.
        toast.error(
          error instanceof ORPCError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      },
      onSettled: (_data, _error, input) => {
        drafts.current.delete(input);
      },
    }),
  );

  const hasImage = attachment?.key != null;
  // An image still uploading has no key yet, so it can't be sent.
  const canSend =
    !isUploading && attachment?.key !== null && (!isEmpty || hasImage);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || isUploading) return;

    // Read live, not from state: the editor and attachment are cleared below,
    // so a second submit before the next render finds nothing to send.
    const image = attachmentRef.current;
    const hasText = editor.state.doc.textContent.trim() !== "";
    if (image?.key === null || (!hasText && !image)) return;

    const editorContent = hasText ? editor.getJSON() : null;
    // The server validates again; checking here gives the specific message.
    const parsed = createMessageSchema.safeParse({
      channelId,
      content: editorContent ? JSON.stringify(editorContent) : "",
      imageKey: image?.key ?? undefined,
      parentId,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid message.");
      return;
    }

    const input = parsed.data;
    drafts.current.set(input, {
      optimisticId: optimisticMessageId(),
      editorContent,
      attachment: image,
    });
    // The optimistic message shows this preview now.
    if (image) ownedPreviews.current.delete(image.previewUrl);
    commitAttachment(null);
    editor.chain().clearContent().focus().run();
    // It was about the message just sent.
    improved.reset();
    sendMessage.mutate(input);
  }

  return (
    <form onSubmit={handleSubmit} className="shrink-0 px-4 pb-4">
      <div className="rounded-xl border bg-background shadow-xs transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <ComposerToolbar editor={editor} disabled={false} />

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
                onClick={removeAttachment}
                className="absolute -top-2 -right-2 size-6 rounded-full border shadow-xs"
              >
                <X aria-hidden />
              </Button>
            </div>
          </div>
        )}

        {improved.status !== "idle" && (
          <ImprovePreview
            status={improved.status}
            text={improved.text}
            onStop={() => {
              improved.stop();
              editor?.commands.focus();
            }}
            onReplace={replaceDraft}
            onDiscard={() => {
              improved.reset();
              editor?.commands.focus();
            }}
          />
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

        <div className="flex items-center gap-1 p-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isUploading}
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

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isEmpty || improved.status === "streaming"}
            onClick={improveDraft}
            className="text-muted-foreground"
          >
            <Sparkles aria-hidden />
            Improve
          </Button>

          <Button
            type="submit"
            size="sm"
            disabled={!canSend}
            className="ml-auto"
          >
            <SendHorizontal aria-hidden />
            Send
          </Button>
        </div>
      </div>
    </form>
  );
}
