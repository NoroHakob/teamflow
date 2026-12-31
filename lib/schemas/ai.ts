import { z } from "zod";

import { messageContentSchema } from "@/lib/schemas/message";

export const summarizeThreadSchema = z.object({
  /** Id of the thread's top-level message; the server checks it. */
  messageId: z.string().min(1),
});

/** The draft, with the same format and limits as a message to send. */
export const improveMessageSchema = z.object({
  content: messageContentSchema.refine((content) => content !== "", {
    error: "Write something to improve first.",
  }),
});
