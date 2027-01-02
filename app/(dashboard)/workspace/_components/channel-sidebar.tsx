"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Hash } from "lucide-react";

import type { ChannelList, Member, MemberList } from "@/lib/schemas/dto";
import { orpc } from "@/lib/orpc";
import { channelPath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import { CreateChannelDialog } from "./create-channel-dialog";
import { InviteMemberDialog } from "./invite-member-dialog";
import { RealtimeStatusDot, useOnlineUsers } from "./realtime-provider";
import { initialsFor } from "./user-nav";

/** Online members first; both groups by name. */
function sortByPresence(members: Member[], online: ReadonlySet<string>) {
  return [...members].sort(
    (a, b) =>
      Number(online.has(b.id)) - Number(online.has(a.id)) ||
      a.name.localeCompare(b.name),
  );
}

function SidebarSection({
  label,
  detail,
  action,
  children,
}: {
  label: string;
  /** Small text after the label. */
  detail?: string;
  /** Sits next to the trigger, not inside it: buttons can't be nested. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Collapsible defaultOpen>
      <div className="flex items-center gap-1">
        <CollapsibleTrigger className="group flex h-7 min-w-0 flex-1 items-center gap-1 rounded-md px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <ChevronRight
            aria-hidden
            className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-90"
          />
          <span className="truncate">{label}</span>
          {detail && (
            <span className="ml-1 shrink-0 font-normal">{detail}</span>
          )}
        </CollapsibleTrigger>
        {action}
      </div>
      <CollapsibleContent>
        <ul className="flex flex-col gap-0.5 pt-1">{children}</ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

function MemberItem({
  member,
  isOnline,
}: {
  member: Member;
  /** Undefined while presence isn't known: shows nothing. */
  isOnline?: boolean;
}) {
  return (
    <li className="flex items-center gap-2 px-2 py-1">
      <Avatar className="rounded-lg after:rounded-lg">
        {member.picture && (
          <AvatarImage src={member.picture} alt="" className="rounded-lg" />
        )}
        <AvatarFallback
          aria-hidden
          className="rounded-lg bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
        >
          {initialsFor(member.name)}
        </AvatarFallback>
        {isOnline && (
          <AvatarBadge
            role="img"
            aria-label="Online"
            className="-right-0.5 -bottom-0.5 bg-green-500 ring-sidebar"
          />
        )}
        {isOnline === false && <span className="sr-only">Offline</span>}
      </Avatar>
      <div className="grid min-w-0 flex-1 leading-tight">
        <span className="truncate text-sm font-medium">{member.name}</span>
        {member.email && (
          <span className="truncate text-xs text-muted-foreground">
            {member.email}
          </span>
        )}
      </div>
    </li>
  );
}

export function ChannelSidebar({
  workspaceId,
  workspaceName,
  initialChannels,
  initialMembers,
}: {
  workspaceId: string;
  workspaceName: string;
  /** Fetched by the server layout; seeds the query so there's no loading state. */
  initialChannels: ChannelList;
  /** Same for the members; null if the server could not load them. */
  initialMembers: MemberList | null;
}) {
  // channel.list always answers for the session's workspace and takes no
  // input. workspaceId in the key gives each workspace its own cache entry, so
  // one workspace's channels are never shown under another. The key still
  // starts with orpc.channel.list.key(), so invalidating that refetches it.
  const { data } = useQuery(
    orpc.channel.list.queryOptions({
      queryKey: [...orpc.channel.list.queryKey(), workspaceId],
      initialData: initialChannels,
    }),
  );
  // If the session switched workspaces elsewhere (another tab), a refetch
  // answers for that workspace: keep this page's list until it navigates.
  const channels =
    data?.workspaceId === workspaceId ? data.channels : initialChannels.channels;

  // Same pattern as the channels. Without initial data it loads in the browser.
  const membersQuery = useQuery(
    orpc.member.list.queryOptions({
      queryKey: [...orpc.member.list.queryKey(), workspaceId],
      initialData: initialMembers ?? undefined,
    }),
  );
  const members =
    membersQuery.data?.workspaceId === workspaceId
      ? membersQuery.data.members
      : initialMembers?.members;

  // Null while realtime is off or disconnected: then the list stays as it is.
  const online = useOnlineUsers();
  const onlineCount = online
    ? members?.filter(({ id }) => online.has(id)).length
    : undefined;
  const sortedMembers =
    members && online ? sortByPresence(members, online) : members;

  // Undefined outside a channel route (e.g. while redirecting to the first one).
  const { channelId } = useParams<{ channelId?: string }>();

  return (
    <aside
      aria-label="Channels and members"
      className="flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-border px-4">
        <h2 title={workspaceName} className="truncate font-semibold">
          {workspaceName}
        </h2>
        <RealtimeStatusDot />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
        <SidebarSection
          label="Channels"
          action={<CreateChannelDialog workspaceId={workspaceId} />}
        >
          {channels.map((channel) => {
            const isActive = channel.id === channelId;

            return (
              <li key={channel.id}>
                <Link
                  href={channelPath(workspaceId, channel.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    isActive
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <Hash aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">{channel.name}</span>
                </Link>
              </li>
            );
          })}
        </SidebarSection>

        <SidebarSection
          label="Members"
          detail={
            onlineCount === undefined ? undefined : `${onlineCount} online`
          }
          action={<InviteMemberDialog />}
        >
          {sortedMembers ? (
            sortedMembers.map((member) => (
              <MemberItem
                key={member.id}
                member={member}
                isOnline={online?.has(member.id)}
              />
            ))
          ) : (
            <li className="px-2 py-1 text-sm text-muted-foreground">
              {membersQuery.isError
                ? "Could not load members."
                : "Loading members…"}
            </li>
          )}
        </SidebarSection>
      </div>
    </aside>
  );
}
