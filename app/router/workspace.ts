import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

import { authed } from "./base";

export type Workspace = { id: string; name: string };

// Workspaces = the user's Kinde organizations.
// Names come from the ID token "organizations" claim. Until that claim is
// enabled in Kinde, only org codes are available, so the code doubles as name.
export const listWorkspaces = authed.handler(async (): Promise<Workspace[]> => {
  const { getUserOrganizations } = getKindeServerSession();
  const result = await getUserOrganizations();
  if (!result) return [];

  const names = new Map<string, string>();
  for (const org of result.orgs) {
    if (org.code && org.name) names.set(org.code, org.name);
  }

  // orgCodes is the source of truth for membership; dedupe, keep token order.
  const codes = [...new Set(result.orgCodes.filter(Boolean))];

  return codes.map((code) => ({ id: code, name: names.get(code) ?? code }));
});

export const workspaceRouter = {
  list: listWorkspaces,
};
