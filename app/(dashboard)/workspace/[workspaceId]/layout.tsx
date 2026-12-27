import { notFound, redirect } from "next/navigation";

import { switchWorkspacePath } from "@/lib/routes";

import { ChannelSidebar } from "../_components/channel-sidebar";
import { CurrentAuthorProvider } from "../_components/current-author";
import {
  getChannels,
  getCurrentAuthor,
  getNavUser,
  getSessionWorkspaceId,
  getWorkspaces,
} from "../_lib/queries";

// One workspace: its channel sidebar, then the channel content.
// The data is always the session's current workspace, so the URL must match it.
export default async function WorkspaceIdLayout({
  children,
  params,
}: LayoutProps<"/workspace/[workspaceId]">) {
  const { workspaceId } = await params;

  const [sessionWorkspaceId, { workspaces }, user, author] = await Promise.all([
    getSessionWorkspaceId(),
    getWorkspaces(),
    getNavUser(),
    getCurrentAuthor(),
  ]);

  // The parent layout redirects visitors without a session.
  if (!user || !author) notFound();

  const workspace = workspaces.find(({ id }) => id === workspaceId);

  if (workspaceId !== sessionWorkspaceId) {
    // One of the user's other workspaces (e.g. a shared link): switch the
    // session to it through Kinde, which brings them back to /workspace.
    if (workspace) redirect(switchWorkspacePath(workspaceId));
    // Not a member, or no such workspace: don't reveal which.
    notFound();
  }

  // Rendered on the server, then handed to the sidebar's query as its initial
  // data, so the first render has the list without a loading state.
  const channelList = await getChannels();

  // The composer shows your messages before the server confirms them.
  return (
    <CurrentAuthorProvider author={author}>
      <ChannelSidebar
        workspaceId={workspaceId}
        workspaceName={workspace?.name ?? "Workspace"}
        initialChannels={channelList}
        user={user}
      />
      <main className="flex min-w-0 flex-1 overflow-hidden">{children}</main>
    </CurrentAuthorProvider>
  );
}
