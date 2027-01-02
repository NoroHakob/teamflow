import { notFound, redirect } from "next/navigation";

import { switchWorkspacePath } from "@/lib/routes";

import { ChannelSidebar } from "../_components/channel-sidebar";
import { CurrentAuthorProvider } from "../_components/current-author";
import { RealtimeProvider } from "../_components/realtime-provider";
import {
  getChannels,
  getCurrentAuthor,
  getMembers,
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

  const [sessionWorkspaceId, { workspaces }, author] = await Promise.all([
    getSessionWorkspaceId(),
    getWorkspaces(),
    getCurrentAuthor(),
  ]);

  // The parent layout redirects visitors without a session.
  if (!author) notFound();

  const workspace = workspaces.find(({ id }) => id === workspaceId);

  if (workspaceId !== sessionWorkspaceId) {
    // One of the user's other workspaces (e.g. a shared link): switch the
    // session to it through Kinde, which brings them back to /workspace.
    if (workspace) redirect(switchWorkspacePath(workspaceId));
    // Not a member, or no such workspace: don't reveal which.
    notFound();
  }

  // Rendered on the server, then handed to the sidebar's queries as their
  // initial data, so the first render has the lists without a loading state.
  const [channelList, memberList] = await Promise.all([
    getChannels(),
    getMembers(),
  ]);

  // The composer shows your messages before the server confirms them.
  return (
    <CurrentAuthorProvider author={author}>
      <RealtimeProvider workspaceId={workspaceId}>
        <ChannelSidebar
          workspaceId={workspaceId}
          workspaceName={workspace?.name ?? "Workspace"}
          initialChannels={channelList}
          initialMembers={memberList}
        />
        <main className="flex min-w-0 flex-1 overflow-hidden">{children}</main>
      </RealtimeProvider>
    </CurrentAuthorProvider>
  );
}
