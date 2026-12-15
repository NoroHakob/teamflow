import { LoginLink } from "@kinde-oss/kinde-auth-nextjs/components";

import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { CreateWorkspaceDialog } from "./create-workspace-dialog";
import { UserNav, type UserNavProps } from "./user-nav";

import type { Workspace } from "@/app/router/workspace";

// Fixed palette; white text stays readable on each in light and dark mode.
const WORKSPACE_COLORS = [
  "bg-blue-600",
  "bg-emerald-600",
  "bg-violet-600",
  "bg-rose-600",
  "bg-amber-600",
  "bg-cyan-600",
  "bg-fuchsia-600",
  "bg-indigo-600",
] as const;

// Deterministic: the same name always maps to the same color.
function colorFor(name: string) {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return WORKSPACE_COLORS[Math.abs(hash) % WORKSPACE_COLORS.length];
}

export function WorkspaceRail({
  workspaces,
  currentWorkspace,
  user,
}: {
  workspaces: Workspace[];
  currentWorkspace: string | null;
  user: UserNavProps;
}) {
  return (
    <nav
      aria-label="Workspaces"
      className="flex w-16 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground"
    >
      {workspaces.map((workspace) => {
        const isActive = workspace.id === currentWorkspace;
        const initial = workspace.name.charAt(0).toUpperCase();
        const tileClassName = cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
          colorFor(workspace.name),
          isActive
            ? "ring-2 ring-sidebar-ring ring-offset-2 ring-offset-sidebar"
            : "opacity-60",
        );

        return (
          // Full-width row so the indicator can sit on the rail's left edge.
          <div
            key={workspace.id}
            className="relative flex w-full justify-center"
          >
            <span
              aria-hidden
              className={cn(
                "absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r-full bg-sidebar-foreground transition-all",
                isActive ? "h-8" : "h-0",
              )}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                {isActive ? (
                  <button
                    type="button"
                    aria-label={workspace.name}
                    aria-current="true"
                    className={tileClassName}
                  >
                    {initial}
                  </button>
                ) : (
                  // Signs in to this org through Kinde, which switches the session.
                  <LoginLink
                    orgCode={workspace.id}
                    aria-label={workspace.name}
                    className={tileClassName}
                  >
                    {initial}
                  </LoginLink>
                )}
              </TooltipTrigger>
              <TooltipContent side="right">{workspace.name}</TooltipContent>
            </Tooltip>
          </div>
        );
      })}

      <CreateWorkspaceDialog />

      <div className="mt-auto pt-2">
        <UserNav {...user} />
      </div>
    </nav>
  );
}
