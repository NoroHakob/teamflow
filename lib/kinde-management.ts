import "server-only";

import { ApiError, Organizations, Users, init } from "@kinde/management-api-js";

let initialized = false;

// Configures the Kinde Management API client once per server process.
// init() reads KINDE_DOMAIN, KINDE_MANAGEMENT_CLIENT_ID and
// KINDE_MANAGEMENT_CLIENT_SECRET from the environment. It runs on first use, not
// on import: it throws when KINDE_DOMAIN is missing, and this module is loaded
// with the router by every page.
function ensureInit() {
  if (initialized) return;
  init();
  initialized = true;
}

/** Creates a Kinde organization and returns its org code. */
export async function createKindeOrganization(name: string): Promise<string> {
  ensureInit();

  const result = await Organizations.createOrganization({
    body: { name },
    throwOnError: true,
  });

  const code = result.organization?.code;
  if (!code) throw new Error("Kinde returned no organization code");
  return code;
}

/** Adds an existing Kinde user to an organization; throws if they were not added. */
export async function addUserToKindeOrganization(
  orgCode: string,
  userId: string,
): Promise<void> {
  ensureInit();

  const result = await Organizations.addOrganizationUsers({
    path: { org_code: orgCode },
    body: { users: [{ id: userId }] },
    throwOnError: true,
  });

  // Kinde can answer 200 without adding the user (e.g. directory-managed users).
  if (result.users_blocked?.length || result.users_added?.length === 0) {
    throw new Error("Kinde did not add the user to the organization");
  }
}

/** HTTP status of a Kinde API error, or undefined for any other error. */
export function kindeErrorStatus(error: unknown): number | undefined {
  return error instanceof ApiError ? error.status : undefined;
}

/**
 * One-line description for server logs. For API errors this is only the status
 * and Kinde's error codes, never the raw response body.
 */
export function describeKindeError(error: unknown): string {
  if (error instanceof ApiError) {
    const { errors } = (error.body ?? {}) as { errors?: unknown };
    const codes = Array.isArray(errors)
      ? errors.map((item) => item?.code).filter(Boolean)
      : [];
    return `Kinde API ${error.status} [${codes.join(", ") || "no error code"}]`;
  }
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : "Unknown error";
}

/** A Kinde user reduced to the fields the app uses. */
export type KindeMember = {
  id: string;
  name: string;
  email: string;
  picture: string | null;
};

function toKindeMember(user: {
  id?: string | null;
  email?: string | null;
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  picture?: string | null;
}): KindeMember | null {
  if (!user.id) return null;
  const email = user.email ?? "";
  const fullName =
    user.full_name?.trim() ||
    [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return {
    id: user.id,
    name: fullName || email || "User",
    email,
    picture: user.picture || null,
  };
}

const MEMBERS_PAGE_SIZE = 100;
const MEMBERS_MAX_PAGES = 5;

/** Users of an organization by name; at most the first 500. */
export async function listKindeOrganizationMembers(
  orgCode: string,
): Promise<KindeMember[]> {
  ensureInit();

  // Keyed by id: a user joining between two page requests can shift the pages.
  const members = new Map<string, KindeMember>();
  let nextToken: string | undefined;

  for (let page = 0; page < MEMBERS_MAX_PAGES; page++) {
    const result = await Organizations.getOrganizationUsers({
      path: { org_code: orgCode },
      query: {
        sort: "name_asc",
        page_size: MEMBERS_PAGE_SIZE,
        next_token: nextToken,
      },
      throwOnError: true,
    });
    const countBefore = members.size;
    for (const user of result.organization_users ?? []) {
      const member = toKindeMember(user);
      if (member) members.set(member.id, member);
    }
    nextToken = result.next_token || undefined;
    // Kinde sends a token even with the last page, so also stop once a page
    // brings nobody new. (A short page proves nothing: Kinde may cap its size.)
    if (!nextToken || members.size === countBefore) break;
  }

  return [...members.values()];
}

/** The Kinde user who signs in with this (lowercase) email, or null. */
export async function findKindeUserByEmail(
  email: string,
): Promise<{ member: KindeMember; orgCodes: string[] } | null> {
  ensureInit();

  const result = await Users.getUsers({
    query: { email, expand: "organizations,identities" },
    throwOnError: true,
  });

  // Don't rely on the filter being exact: adding the wrong person would give
  // them access to the workspace.
  const user = result.users?.find(
    (candidate) =>
      candidate.email?.toLowerCase() === email ||
      candidate.identities?.some(
        ({ type, identity }) =>
          type === "email" && identity?.toLowerCase() === email,
      ),
  );
  const member = user && toKindeMember(user);
  return member ? { member, orgCodes: user.organizations ?? [] } : null;
}

/**
 * Adds an existing Kinde user to an organization and says what happened.
 * "blocked": directory sync manages the user in another organization.
 * "unchanged": Kinde added nobody, i.e. they already belong to it.
 */
export async function inviteUserToKindeOrganization(
  orgCode: string,
  userId: string,
): Promise<"added" | "blocked" | "unchanged"> {
  ensureInit();

  const result = await Organizations.addOrganizationUsers({
    path: { org_code: orgCode },
    body: { users: [{ id: userId }] },
    throwOnError: true,
  });

  if (result.users_blocked?.length) return "blocked";
  return result.users_added?.length === 0 ? "unchanged" : "added";
}

/** Creates a Kinde user who signs in with this email, as an organization member. */
export async function createKindeOrganizationMember(
  orgCode: string,
  { name, email }: { name: string; email: string },
): Promise<KindeMember> {
  ensureInit();

  const [givenName, ...rest] = name.split(/\s+/);
  const familyName = rest.join(" ");

  const result = await Users.createUser({
    body: {
      profile: {
        given_name: givenName,
        ...(familyName && { family_name: familyName }),
      },
      organization_code: orgCode,
      // Typed in by someone else, so its owner still has to prove it's theirs.
      identities: [{ type: "email", is_verified: false, details: { email } }],
    },
    throwOnError: true,
  });

  if (!result.id) throw new Error("Kinde returned no user id");
  // Kinde can create the user but not the identity they would sign in with.
  if (result.identities?.some((identity) => identity.result?.created === false)) {
    throw new Error("Kinde did not create the email identity");
  }

  return { id: result.id, name, email, picture: null };
}

/**
 * Error type for logs where the request holds personal data: the status and
 * Kinde's error codes, or only the error's name. Unlike describeKindeError it
 * leaves out messages, which can quote a response (e.g. JSON parse errors).
 */
export function kindeErrorType(error: unknown): string {
  if (error instanceof ApiError) {
    const { errors } = (error.body ?? {}) as { errors?: unknown };
    const codes = Array.isArray(errors)
      ? errors
          .map((item) => item?.code)
          .filter((code) => typeof code === "string" && /^\w+$/.test(code))
      : [];
    return `Kinde API ${error.status} [${codes.join(", ") || "no error code"}]`;
  }
  return error instanceof Error ? error.name : "unknown";
}
