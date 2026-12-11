import { Plus } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type Workspace = { id: string; name: string };

// TODO: replace with real workspaces from oRPC
const MOCK_WORKSPACES: Workspace[] = [
  { id: "ws_1", name: "Acme Inc" },
  { id: "ws_2", name: "Design Team" },
  { id: "ws_3", name: "Side Project" },
];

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

export function WorkspaceRail() {
  return (
    <nav
      aria-label="Workspaces"
      className="flex w-16 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground"
    >
      {MOCK_WORKSPACES.map((workspace) => (
        <Tooltip key={workspace.id}>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={workspace.name}
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
                colorFor(workspace.name),
              )}
            >
              {workspace.name.charAt(0).toUpperCase()}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{workspace.name}</TooltipContent>
        </Tooltip>
      ))}

      <Tooltip>
        <TooltipTrigger asChild>
          {/* TODO: open the create-workspace flow */}
          <button
            type="button"
            aria-label="Create workspace"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-muted-foreground/40 text-muted-foreground transition-colors hover:border-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <Plus className="size-5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Create workspace</TooltipContent>
      </Tooltip>
    </nav>
  );
}
