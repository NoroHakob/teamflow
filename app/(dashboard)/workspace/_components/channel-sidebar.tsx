"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Hash } from "lucide-react";

import type { ChannelList } from "@/app/router/channel";
import { orpc } from "@/lib/orpc";
import { channelPath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import { CreateChannelDialog } from "./create-channel-dialog";
import { initialsFor, type UserNavProps } from "./user-nav";

function SidebarSection({
  label,
  action,
  children,
}: {
  label: string;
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
        </CollapsibleTrigger>
        {action}
      </div>
      <CollapsibleContent>
        <ul className="flex flex-col gap-0.5 pt-1">{children}</ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function ChannelSidebar({
  workspaceId,
  workspaceName,
  initialChannels,
  user,
}: {
  workspaceId: string;
  workspaceName: string;
  /** Fetched by the server layout; seeds the query so there's no loading state. */
  initialChannels: ChannelList;
  user: UserNavProps;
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

  // Undefined outside a channel route (e.g. while redirecting to the first one).
  const { channelId } = useParams<{ channelId?: string }>();

  return (
    <aside
      aria-label="Channels and members"
      className="flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <header className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
        <h2 title={workspaceName} className="truncate font-semibold">
          {workspaceName}
        </h2>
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

        <SidebarSection label="Members">
          {/* TODO: list every workspace member, not just the current user. */}
          <li className="flex items-center gap-2 px-2 py-1">
            <Avatar className="rounded-lg after:rounded-lg">
              {user.picture && (
                <AvatarImage
                  src={user.picture}
                  alt=""
                  className="rounded-lg"
                />
              )}
              <AvatarFallback
                aria-hidden
                className="rounded-lg bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
              >
                {initialsFor(user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 flex-1 leading-tight">
              <span className="truncate text-sm font-medium">{user.name}</span>
              {user.email && (
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              )}
            </div>
          </li>
        </SidebarSection>
      </div>
    </aside>
  );
}
