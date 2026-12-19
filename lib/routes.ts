// URL builders shared by server components and client components.

export function workspacePath(workspaceId: string) {
  return `/workspace/${encodeURIComponent(workspaceId)}`;
}

export function channelPath(workspaceId: string, channelId: string) {
  return `${workspacePath(workspaceId)}/channel/${encodeURIComponent(channelId)}`;
}

/** Kinde login for an org: switches the session to that workspace. */
export function switchWorkspacePath(workspaceId: string) {
  return `/api/auth/login?${new URLSearchParams({ org_code: workspaceId })}`;
}
