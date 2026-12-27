import { ORPCError } from "@orpc/server";

import {
  createKindeOrganizationMember,
  findKindeUserByEmail,
  inviteUserToKindeOrganization,
  kindeErrorStatus,
  kindeErrorType,
  listKindeOrganizationMembers,
} from "@/lib/kinde-management";
import {
  memberListSchema,
  memberSchema,
  type Member,
  type MemberList,
} from "@/lib/schemas/dto";
import { inviteMemberSchema } from "@/lib/schemas/member";

import { authed } from "./base";
import { securedInvite, securedRead } from "./middlewares/arcjet";
import { requireWorkspace } from "./middlewares/workspace";

// Members = the users of the session's current Kinde organization.

// Runs one Kinde call. A failure is logged by type and status only (requests
// and responses hold names and emails) and becomes an error safe to show users.
// `scope` is what the call needs on the M2M application in Kinde.
async function callKinde<T>(
  procedure: string,
  scope: string,
  messages: { denied: string; failed: string; rejected?: string },
  call: () => Promise<T>,
): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const status = kindeErrorStatus(error);
    const denied = status === 401 || status === 403;
    console.error(
      `[${procedure}] ${kindeErrorType(error)}${
        denied
          ? `; check that the Kinde M2M application has the scope ${scope}, then restart the server`
          : ""
      }`,
    );

    if (denied) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: messages.denied,
      });
    }
    if (status === 429) {
      throw new ORPCError("TOO_MANY_REQUESTS", {
        message: "Too many requests. Please wait a moment and try again.",
      });
    }
    if (status === 400 && messages.rejected) {
      throw new ORPCError("BAD_REQUEST", { message: messages.rejected });
    }
    throw new ORPCError("INTERNAL_SERVER_ERROR", { message: messages.failed });
  }
}

export const listMembers = authed
  .use(securedRead)
  .use(requireWorkspace)
  .output(memberListSchema)
  .handler(async ({ context }): Promise<MemberList> => {
    const { workspaceId } = context;
    const members = await callKinde(
      "member.list",
      "read:organization_users",
      {
        denied: "This app doesn't have permission to list members in Kinde.",
        failed: "Could not load members. Please try again later.",
      },
      () => listKindeOrganizationMembers(workspaceId),
    );
    return { workspaceId, members };
  });

const INVITE_MESSAGES = {
  denied: "This app doesn't have permission to invite members in Kinde.",
  failed: "Could not invite this person. Please try again later.",
  rejected: "This person could not be invited. Check the name and email.",
};

function alreadyMember() {
  return new ORPCError("CONFLICT", {
    message: "This person is already a member.",
  });
}

export const inviteMember = authed
  .use(securedInvite)
  .use(requireWorkspace)
  .input(inviteMemberSchema)
  .output(memberSchema)
  .handler(async ({ input, context }): Promise<Member> => {
    const { workspaceId } = context;

    const existing = await callKinde(
      "member.invite",
      "read:users",
      INVITE_MESSAGES,
      () => findKindeUserByEmail(input.email),
    );

    if (!existing) {
      return callKinde("member.invite", "create:users", INVITE_MESSAGES, () =>
        createKindeOrganizationMember(workspaceId, input),
      );
    }

    if (existing.orgCodes.includes(workspaceId)) throw alreadyMember();

    const outcome = await callKinde(
      "member.invite",
      "create:organization_users",
      INVITE_MESSAGES,
      () => inviteUserToKindeOrganization(workspaceId, existing.member.id),
    );
    // Someone else added them since the lookup.
    if (outcome === "unchanged") throw alreadyMember();
    if (outcome === "blocked") {
      throw new ORPCError("FORBIDDEN", {
        message:
          "This person's account is managed by another organization, so they can't be added.",
      });
    }

    // Their own name and picture from Kinde, not the name typed in the form.
    return existing.member;
  });

export const memberRouter = {
  list: listMembers,
  invite: inviteMember,
};
