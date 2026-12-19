import { notFound, redirect } from "next/navigation";

import { channelPath } from "@/lib/routes";

import { getChannels } from "../_lib/queries";

// /workspace/[workspaceId] has no content of its own: open its first channel.
export default async function WorkspaceIdPage({
  params,
}: PageProps<"/workspace/[workspaceId]">) {
  const { workspaceId } = await params;
  const { workspaceId: currentWorkspaceId, channels } = await getChannels();

  // The layout switches workspaces or 404s first; this only guards the data.
  const firstChannel =
    workspaceId === currentWorkspaceId ? channels[0] : undefined;
  if (!firstChannel) notFound();

  redirect(channelPath(workspaceId, firstChannel.id));
}
