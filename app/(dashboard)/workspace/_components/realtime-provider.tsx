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

import {
  presenceEventSchema,
  realtimeEventSchema,
  type PresenceEvent,
} from "@/lib/schemas/realtime";
import { cn } from "@/lib/utils";

import { connectRealtime, type RealtimeStatus } from "./realtime-connection";

/** Payloads come from the network: validate them before use. */
export type RealtimeHandler = (payload: unknown) => void;

type Realtime = {
  status: RealtimeStatus;
  /** Calls `handler` for every event of this type; returns the unsubscribe. */
  subscribe: (type: string, handler: RealtimeHandler) => () => void;
};

const RealtimeContext = createContext<Realtime | null>(null);

/** User ids; null while unknown: realtime is off or not connected. */
export type OnlineUsers = ReadonlySet<string> | null;

// Its own context, so presence changes only re-render what shows them.
const OnlineUsersContext = createContext<OnlineUsers>(null);

const HOST = process.env.NEXT_PUBLIC_REALTIME_HOST?.trim();

function parseEvent(data: unknown) {
  if (typeof data !== "string") return null;
  try {
    return realtimeEventSchema.safeParse(JSON.parse(data)).data ?? null;
  } catch {
    return null;
  }
}

/** The online users after a presence event. */
function applyPresence(online: OnlineUsers, event: PresenceEvent): OnlineUsers {
  if (event.type === "presence:snapshot") {
    return new Set(event.payload.users.map(({ userId }) => userId));
  }
  // Changes only mean something on top of a snapshot.
  if (!online) return online;
  const next = new Set(online);
  if (event.type === "presence:join") next.add(event.payload.userId);
  else next.delete(event.payload.userId);
  return next;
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
  const [onlineUsers, setOnlineUsers] = useState<OnlineUsers>(null);
  const handlers = useRef(new Map<string, Set<RealtimeHandler>>());

  useEffect(() => {
    if (!HOST) {
      // Not an error: realtime is optional. Said out loud because nothing else
      // shows why there is no connection.
      if (process.env.NODE_ENV === "development") {
        console.info(
          "[realtime] off: NEXT_PUBLIC_REALTIME_HOST is not set. After adding it to .env.local, restart next dev.",
        );
      }
      return;
    }

    return connectRealtime({
      host: HOST,
      workspaceId,
      onStatus: (next) => {
        setStatus(next);
        // Unknown until the next connection's snapshot.
        if (next !== "connected") setOnlineUsers(null);
      },
      onMessage: (data) => {
        const event = parseEvent(data);
        if (!event) return;
        const presence = presenceEventSchema.safeParse(event).data;
        if (presence) {
          setOnlineUsers((online) => applyPresence(online, presence));
        }
        // A copy: handlers may unsubscribe while running.
        for (const handler of [...(handlers.current.get(event.type) ?? [])]) {
          handler(event.payload);
        }
      },
    });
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
      <OnlineUsersContext.Provider value={onlineUsers}>
        {children}
      </OnlineUsersContext.Provider>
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

/** Who is online in the workspace, or null while that isn't known. */
export function useOnlineUsers() {
  return useContext(OnlineUsersContext);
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
