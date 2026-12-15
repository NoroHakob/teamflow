import { redirect } from "next/navigation";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

// Must come before lib/orpc so `client` is the in-process server client.
import "@/lib/orpc.server";
import { client } from "@/lib/orpc";

import { ChannelSidebar } from "./_components/channel-sidebar";
import { WorkspaceRail } from "./_components/workspace-rail";

// Dashboard shell: workspace rail, channel sidebar, then the route content.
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

  const email = user.email ?? "";
  const fullName = [user.given_name, user.family_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  const navUser = {
    name: fullName || email || "User",
    email,
    picture: user.picture ?? null,
  };

  // Direct in-process call (no HTTP); fetched before render, so no loading state.
  const { workspaces, currentWorkspace } = await client.workspace.list();
  const workspaceName =
    workspaces.find(({ id }) => id === currentWorkspace)?.name ?? "Workspace";

  return (
    <div className="flex h-svh w-full overflow-hidden">
      <WorkspaceRail
        workspaces={workspaces}
        currentWorkspace={currentWorkspace}
        user={navUser}
      />
      <ChannelSidebar workspaceName={workspaceName} user={navUser} />
      <main className="flex flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
