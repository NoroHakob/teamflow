import "server-only";

import { ApiError, Organizations, init } from "@kinde/management-api-js";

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
