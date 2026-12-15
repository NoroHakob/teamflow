import { ORPCError } from "@orpc/server";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

import {
  addUserToKindeOrganization,
  createKindeOrganization,
  describeKindeError,
  kindeErrorStatus,
} from "@/lib/kinde-management";
import { createWorkspaceSchema } from "@/lib/schemas/workspace";

import { authed } from "./base";
import { securedRead, securedWrite } from "./middlewares/arcjet";

export type Workspace = { id: string; name: string };

export type WorkspaceList = {
  workspaces: Workspace[];
  /** Org code of the session's current organization, else the first workspace. */
  currentWorkspace: string | null;
};

// Workspaces = the user's Kinde organizations.
// Names come from the ID token "organizations" claim. Until that claim is
// enabled in Kinde, only org codes are available, so the code doubles as name.
export const listWorkspaces = authed
  .use(securedRead)
  .handler(async (): Promise<WorkspaceList> => {
    const { getOrganization, getUserOrganizations } = getKindeServerSession();
    const [current, result] = await Promise.all([
      getOrganization(),
      getUserOrganizations(),
    ]);
    if (!result) {
      return { workspaces: [], currentWorkspace: current?.orgCode ?? null };
    }

    const names = new Map<string, string>();
    for (const org of result.orgs) {
      if (org.code && org.name) names.set(org.code, org.name);
    }

    // orgCodes is the source of truth for membership; dedupe, keep token order.
    const codes = [...new Set(result.orgCodes.filter(Boolean))];

    const workspaces = codes.map((code) => ({
      id: code,
      name: names.get(code) ?? code,
    }));

    return {
      workspaces,
      // The org this session is signed in to; null when the token has no org.
      currentWorkspace: current?.orgCode ?? workspaces[0]?.id ?? null,
    };
  });

// Maps a failed organization creation to a message that is safe to show users.
function toCreateError(error: unknown) {
  switch (kindeErrorStatus(error)) {
    case 400:
      return new ORPCError("BAD_REQUEST", {
        message: "This workspace could not be created. Try a different name.",
      });
    case 429:
      return new ORPCError("TOO_MANY_REQUESTS", {
        message: "Too many requests. Please wait a moment and try again.",
      });
    default:
      return new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Could not create the workspace. Please try again later.",
      });
  }
}

export const createWorkspace = authed
  .use(securedWrite)
  .input(createWorkspaceSchema)
  .handler(async ({ input, context }): Promise<Workspace> => {
    let orgCode: string;
    try {
      orgCode = await createKindeOrganization(input.name);
    } catch (error) {
      console.error(
        `[workspace.create] creating organization failed: ${describeKindeError(error)}`,
      );
      throw toCreateError(error);
    }

    try {
      await addUserToKindeOrganization(orgCode, context.user.id);
    } catch (error) {
      // The org now exists without its creator; log its code for manual cleanup.
      console.error(
        `[workspace.create] organization ${orgCode} created, but adding its creator failed: ${describeKindeError(error)}`,
      );
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message:
          "The workspace was created, but you could not be added to it. Please contact support instead of trying again.",
      });
    }

    // workspace.list reads the session tokens, so get new ones that include this
    // org. refreshTokens() returns null on failure instead of throwing. The
    // workspace is fully created by now, so a failed refresh is not an error: it
    // only delays the workspace showing up until the next refresh or login.
    const refreshed = await getKindeServerSession().refreshTokens();
    if (!refreshed) {
      console.warn(
        `[workspace.create] organization ${orgCode} created, but refreshing the session tokens failed`,
      );
    }

    return { id: orgCode, name: input.name };
  });

export const workspaceRouter = {
  list: listWorkspaces,
  create: createWorkspace,
};
