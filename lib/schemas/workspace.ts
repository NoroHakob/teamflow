import { z } from "zod";

// Shared between the client form and (later) the oRPC workspace.create procedure.
export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Workspace name must be at least 2 characters." })
    .max(50, { error: "Workspace name must be 50 characters or fewer." }),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
