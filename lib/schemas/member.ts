import { z } from "zod";

// Shared between the client form and the oRPC member.invite procedure.
export const inviteMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Name is required." })
    .max(60, { error: "Name must be 60 characters or fewer." }),
  // Trimmed and lowercased first, so the format check sees the final value.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, { error: "Email must be 254 characters or fewer." })
    .pipe(z.email({ error: "Enter a valid email address." })),
});

export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
