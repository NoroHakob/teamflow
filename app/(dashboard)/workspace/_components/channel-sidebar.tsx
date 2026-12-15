"use client";

import type { ReactNode } from "react";
import { ChevronRight, Hash } from "lucide-react";

import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import { CreateChannelDialog } from "./create-channel-dialog";
import { initialsFor, type UserNavProps } from "./user-nav";

// TODO: replace with the workspace's real channels after Prisma.
const MOCK_CHANNELS = [
  { id: "general", name: "general" },
  { id: "random", name: "random" },
  { id: "dev", name: "dev" },
];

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
  workspaceName,
  user,
}: {
  workspaceName: string;
  user: UserNavProps;
}) {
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
        <SidebarSection label="Channels" action={<CreateChannelDialog />}>
          {MOCK_CHANNELS.map((channel, index) => {
            // TODO: derive from the route once channels have pages.
            const isActive = index === 0;

            return (
              <li key={channel.id}>
                <button
                  type="button"
                  aria-current={isActive ? "true" : undefined}
                  className={cn(
                    "flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    isActive
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <Hash aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">{channel.name}</span>
                </button>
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
            <span className="truncate text-sm">{user.name}</span>
          </li>
        </SidebarSection>
      </div>
    </aside>
  );
}
