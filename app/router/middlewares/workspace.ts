import { ORPCError } from "@orpc/server";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

import { os, type AuthedUser, type InitialContext } from "../base";

// Scopes a procedure to the workspace the session is signed in to (its current
// Kinde organization). The workspace is never taken from client input: Kinde
// only issues a token for an org the user belongs to, so this is also the
// membership check. Use after requireAuth (`authed`) and the Arcjet middleware.
export const requireWorkspace = os
  .$context<InitialContext & { user: AuthedUser }>()
  .middleware(async ({ next }) => {
    const organization = await getKindeServerSession().getOrganization();
    const workspaceId = organization?.orgCode;

    if (!workspaceId) {
      throw new ORPCError("FORBIDDEN", {
        message: "Select a workspace first.",
      });
    }

    return next({ context: { workspaceId } });
  });
