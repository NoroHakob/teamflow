import { redirect } from "next/navigation";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

import { getWorkspaces, toNavUser } from "./_lib/queries";
import { WorkspaceRail } from "./_components/workspace-rail";

// Dashboard shell: the workspace rail, then the route content. The channel
// sidebar belongs to one workspace, so it lives in [workspaceId]/layout.tsx.
// proxy.ts already guards /workspace; this is an extra server-side check so the
// shell never renders without a session.
export default async function WorkspaceLayout({
  children,
}: LayoutProps<"/workspace">) {
  const { isAuthenticated, getUser } = getKindeServerSession();

  if (!(await isAuthenticated())) {
    redirect("/api/auth/login");
  }

  const user = await getUser();
  if (!user) {
    redirect("/api/auth/login");
  }

  const navUser = toNavUser(user);

  // Direct in-process call (no HTTP); fetched before render, so no loading state.
  const { workspaces, currentWorkspace } = await getWorkspaces();

  return (
    <div className="flex h-svh w-full overflow-hidden">
      <WorkspaceRail
        workspaces={workspaces}
        currentWorkspace={currentWorkspace}
        user={navUser}
      />
      <div className="flex min-w-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
