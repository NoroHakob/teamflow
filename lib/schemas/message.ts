import { z } from "zod";

import {
  parseRichText,
  richTextToPlainText,
  trimRichText,
} from "@/lib/schemas/rich-text";

export const MESSAGE_MAX_LENGTH = 4000;

export const createMessageSchema = z.object({
  channelId: z.string().min(1, { error: "Choose a channel first." }),
  // Serialized TipTap JSON. The output is re-serialized from the validated
  // document, so nothing the client sent is stored as is.
  content: z.string({ error: "Message must be text." }).transform((json, ctx) => {
    const fail = (message: string) => {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    };

    const parsed = parseRichText(json);
    if (!parsed.success) return fail(parsed.error);

    // The limits apply to what people read, not to the JSON around it.
    const { length } = richTextToPlainText(parsed.doc).trim();
    if (length === 0) return fail("Message can't be empty.");
    if (length > MESSAGE_MAX_LENGTH) {
      return fail(
        `Message must be ${MESSAGE_MAX_LENGTH.toLocaleString("en-US")} characters or fewer.`,
      );
    }

    return JSON.stringify(trimRichText(parsed.doc));
  }),
});

export type CreateMessageInput = z.infer<typeof createMessageSchema>;

export const listMessagesSchema = z.object({
  channelId: z.string().min(1),
  /** Id of a message in the channel: return the messages older than it. */
  cursor: z.string().min(1).optional(),
  limit: z.int().min(1).max(50).default(30),
});
