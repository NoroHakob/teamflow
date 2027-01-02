"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ORPCError } from "@orpc/client";
import { PartySocket } from "partysocket";

import { client } from "@/lib/orpc";
import { realtimeEventSchema } from "@/lib/schemas/realtime";
import { cn } from "@/lib/utils";

/** "disabled": not configured, or the session no longer fits this workspace. */
export type RealtimeStatus = "disabled" | "connecting" | "connected";

/** Payloads come from the network: validate them before use. */
export type RealtimeHandler = (payload: unknown) => void;

type Realtime = {
  status: RealtimeStatus;
  /** Calls `handler` for every event of this type; returns the unsubscribe. */
  subscribe: (type: string, handler: RealtimeHandler) => () => void;
};

const RealtimeContext = createContext<Realtime | null>(null);

const HOST = process.env.NEXT_PUBLIC_REALTIME_HOST?.trim();

function parseEvent(data: unknown) {
  if (typeof data !== "string") return null;
  try {
    return realtimeEventSchema.safeParse(JSON.parse(data)).data ?? null;
  } catch {
    return null;
  }
}

/** Asking again won't help: signed out, or no workspace selected. */
function isRefused(error: unknown) {
  return (
    error instanceof ORPCError &&
    (error.code === "UNAUTHORIZED" || error.code === "FORBIDDEN")
  );
}

/** One connection to the workspace's room, for everything below it. */
export function RealtimeProvider({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const [status, setStatus] = useState<RealtimeStatus>(
    HOST ? "connecting" : "disabled",
  );
  const handlers = useRef(new Map<string, Set<RealtimeHandler>>());

  useEffect(() => {
    if (!HOST) return;
    let isStopped = false;

    /** Closes for good: no more reconnecting. */
    function stop() {
      isStopped = true;
      socket.close();
    }

    const socket = new PartySocket({
      host: HOST,
      party: "workspace-room",
      room: workspaceId,
      maxReconnectionDelay: 30_000,
      // Runs before every connection attempt: tokens live for minutes only. If
      // it throws, the socket tries again later.
      query: async () => {
        if (isStopped) return {};
        try {
          const result = await client.realtime.token();
          // Null: off on the server. Another room: the session has switched
          // workspaces in another tab, so this page's can't be joined.
          if (result?.room === workspaceId) return { token: result.token };
        } catch (error) {
          if (!isRefused(error)) throw error;
        }
        if (!isStopped) {
          stop();
          setStatus("disabled");
        }
        return {};
      },
    });

    socket.addEventListener("open", () => setStatus("connected"));
    // The socket reconnects by itself, unless it was stopped.
    socket.addEventListener("close", () => setStatus("connecting"));
    socket.addEventListener("message", ({ data }) => {
      const event = parseEvent(data);
      if (!event) return;
      // A copy: handlers may unsubscribe while running.
      for (const handler of [...(handlers.current.get(event.type) ?? [])]) {
        handler(event.payload);
      }
    });

    return stop;
  }, [workspaceId]);

  const subscribe = useCallback((type: string, handler: RealtimeHandler) => {
    const byType = handlers.current;
    const forType = byType.get(type) ?? new Set();
    byType.set(type, forType.add(handler));
    return () => {
      forType.delete(handler);
    };
  }, []);

  const value = useMemo(() => ({ status, subscribe }), [status, subscribe]);

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  const realtime = useContext(RealtimeContext);
  if (!realtime) {
    throw new Error("useRealtime must be used inside RealtimeProvider");
  }
  return realtime;
}

/** Shows the connection status during development only. */
export function RealtimeStatusDot() {
  const { status } = useRealtime();
  if (process.env.NODE_ENV !== "development") return null;
  return (
    <span
      role="img"
      aria-label={`Realtime: ${status}`}
      title={`Realtime: ${status}`}
      className={cn(
        "size-2 shrink-0 rounded-full",
        status === "connected" ? "bg-green-500" : "bg-muted-foreground/40",
      )}
    />
  );
}
