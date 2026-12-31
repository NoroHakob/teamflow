import { z } from "zod";

import {
  parseRichText,
  richTextToPlainText,
  trimRichText,
} from "@/lib/schemas/rich-text";

export const MESSAGE_MAX_LENGTH = 4000;

/** Images a message may have; the upload route accepts the same. */
export const MESSAGE_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;
export const MESSAGE_IMAGE_MAX_SIZE = "4MB";
export const MESSAGE_IMAGE_MAX_BYTES = 4 * 1024 * 1024;

// UploadThing keys are URL-safe; anything else can't be one.
const imageKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,128}$/, { error: "Image is invalid." });

// Serialized TipTap JSON. The output is re-serialized from the validated
// document, so nothing the client sent is stored as is.
export const messageContentSchema = z
  .string({ error: "Message must be text." })
  .transform((json, ctx) => {
    const fail = (message: string) => {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    };

    // No text: allowed with an image, checked by the callers. Stored as "".
    if (json.trim() === "") return "";

    const parsed = parseRichText(json);
    if (!parsed.success) return fail(parsed.error);

    // The limits apply to what people read, not to the JSON around it.
    const { length } = richTextToPlainText(parsed.doc).trim();
    if (length === 0) return "";
    if (length > MESSAGE_MAX_LENGTH) {
      return fail(
        `Message must be ${MESSAGE_MAX_LENGTH.toLocaleString("en-US")} characters or fewer.`,
      );
    }

    return JSON.stringify(trimRichText(parsed.doc));
  });

export const createMessageSchema = z
  .object({
    channelId: z.string().min(1, { error: "Choose a channel first." }),
    content: messageContentSchema,
    /** Key of an image the sender uploaded; the server checks who uploaded it. */
    imageKey: imageKeySchema.optional(),
    /** Id of the top-level message this replies to; the server checks it. */
    parentId: z.string().min(1).optional(),
  })
  // Text, an image or both.
  .refine(({ content, imageKey }) => content !== "" || imageKey !== undefined, {
    error: "Message can't be empty.",
    path: ["content"],
  });

export type CreateMessageInput = z.infer<typeof createMessageSchema>;

// Content may be "" only if the message has an image, which only the server
// knows for sure: message.update checks that. The image can't be edited.
export const updateMessageSchema = z.object({
  messageId: z.string().min(1),
  content: messageContentSchema,
});

export const listMessagesSchema = z.object({
  channelId: z.string().min(1),
  /** Id of a message in the channel: return the messages older than it. */
  cursor: z.string().min(1).optional(),
  limit: z.int().min(1).max(50).default(30),
});

export const threadSchema = z.object({
  /** Id of the top-level message the replies belong to. */
  messageId: z.string().min(1),
  /** Id of a reply in the thread: return the replies older than it. */
  cursor: z.string().min(1).optional(),
  limit: z.int().min(1).max(50).default(30),
});
