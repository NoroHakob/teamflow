import { notFound } from "next/navigation";
import { Hash, MessagesSquare } from "lucide-react";

import { getChannels } from "../../../_lib/queries";

export default async function ChannelPage({
  params,
}: PageProps<"/workspace/[workspaceId]/channel/[channelId]">) {
  const { workspaceId, channelId } = await params;
  const { workspaceId: currentWorkspaceId, channels } = await getChannels();

  // Only channels of the session's current workspace, and only under its URL.
  const channel =
    workspaceId === currentWorkspaceId
      ? channels.find(({ id }) => id === channelId)
      : undefined;
  if (!channel) notFound();

  return (
    <section
      aria-labelledby="channel-title"
      className="flex min-w-0 flex-1 flex-col"
    >
      <header className="flex h-14 shrink-0 items-center border-b px-4">
        <h1
          id="channel-title"
          className="flex min-w-0 items-center gap-1 font-semibold"
        >
          <Hash aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{channel.name}</span>
        </h1>
      </header>

      {/* TODO: message list and composer. */}
      <div className="flex flex-1 flex-col items-center justify-center gap-2 overflow-y-auto px-4 text-center">
        <MessagesSquare aria-hidden className="size-10 text-muted-foreground" />
        <p className="font-medium">No messages yet</p>
        <p className="text-sm text-muted-foreground">
          This is the very beginning of #{channel.name}.
        </p>
      </div>
    </section>
  );
}
