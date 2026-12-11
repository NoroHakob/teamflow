import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { CreateWorkspaceDialog } from "./create-workspace-dialog";
import { UserNav, type UserNavProps } from "./user-nav";

type Workspace = { id: string; name: string };

// TODO: replace with real workspaces from oRPC
const MOCK_WORKSPACES: Workspace[] = [
  { id: "ws_1", name: "Acme Inc" },
  { id: "ws_2", name: "Design Team" },
  { id: "ws_3", name: "Side Project" },
];

// TODO: derive from the route / user's current workspace (mock: first item)
const ACTIVE_WORKSPACE_ID = MOCK_WORKSPACES[0]?.id;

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

export function WorkspaceRail({ user }: { user: UserNavProps }) {
  return (
    <nav
      aria-label="Workspaces"
      className="flex w-16 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground"
    >
      {MOCK_WORKSPACES.map((workspace) => {
        const isActive = workspace.id === ACTIVE_WORKSPACE_ID;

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
                <button
                  type="button"
                  aria-label={workspace.name}
                  aria-current={isActive ? "true" : undefined}
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
                    colorFor(workspace.name),
                    isActive
                      ? "ring-2 ring-sidebar-ring ring-offset-2 ring-offset-sidebar"
                      : "opacity-60",
                  )}
                >
                  {workspace.name.charAt(0).toUpperCase()}
                </button>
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
