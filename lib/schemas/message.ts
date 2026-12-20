import { z } from "zod";

export const MESSAGE_MAX_LENGTH = 4000;

export const createMessageSchema = z.object({
  channelId: z.string().min(1, { error: "Choose a channel first." }),
  content: z
    .string({ error: "Message must be text." })
    .trim()
    .min(1, { error: "Message can't be empty." })
    .max(MESSAGE_MAX_LENGTH, {
      error: `Message must be ${MESSAGE_MAX_LENGTH.toLocaleString("en-US")} characters or fewer.`,
    }),
});

export type CreateMessageInput = z.infer<typeof createMessageSchema>;

export const listMessagesSchema = z.object({
  channelId: z.string().min(1),
});
