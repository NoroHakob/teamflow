import { notFound } from "next/navigation";
import { Hash } from "lucide-react";

import { ModeToggle } from "@/components/ui/theme-toggle";

import { getChannels, getMessages } from "../../../_lib/queries";
import { ChannelMessages } from "./_components/channel-messages";
import { ChannelThread } from "./_components/thread-panel";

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

  // message.list checks the channel's workspace again on the server.
  const initialPage = await getMessages(channel.id);

  return (
    // Relative: on narrow screens the thread panel covers this area.
    <div className="relative flex min-w-0 flex-1">
      <section
        aria-labelledby="channel-title"
        className="flex min-w-0 flex-1 flex-col"
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-4">
          <h1
            id="channel-title"
            className="flex min-w-0 items-center gap-1 font-semibold"
          >
            <Hash aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{channel.name}</span>
          </h1>
          <ModeToggle />
        </header>

        {/* Keyed so switching channels starts with a fresh draft and scroll. */}
        <ChannelMessages
          key={channel.id}
          channelId={channel.id}
          channelName={channel.name}
          initialPage={initialPage}
        />
      </section>
      <ChannelThread channelId={channel.id} channelName={channel.name} />
    </div>
  );
}
