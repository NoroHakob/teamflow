import { z } from "zod";

// "  My Channel " → "my-channel". Also used for the live preview in the form.
export function toChannelName(input: string) {
  return input.trim().toLowerCase().replace(/\s+/g, "-");
}

// The rules apply to the transformed name, i.e. what would actually be stored.
export const createChannelSchema = z.object({
  name: z
    .string()
    .transform(toChannelName)
    .pipe(
      z
        .string()
        .min(2, { error: "Channel name must be at least 2 characters." })
        .max(50, { error: "Channel name must be 50 characters or fewer." })
        .regex(/^[a-z0-9-]*$/, {
          error:
            "Channel name can only contain letters (a–z), numbers, spaces and hyphens.",
        }),
    ),
});

export type CreateChannelInput = z.infer<typeof createChannelSchema>;
