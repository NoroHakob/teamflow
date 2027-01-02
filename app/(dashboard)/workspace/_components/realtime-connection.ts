import { ORPCError } from "@orpc/client";
import { PartySocket } from "partysocket";

import { client } from "@/lib/orpc";
import type { ReauthMessage } from "@/lib/schemas/realtime";

/** "disabled": not configured, or the session doesn't fit this workspace. */
export type RealtimeStatus = "disabled" | "connecting" | "connected";

/** Tokens live for 5 minutes, and the server closes connections after that. */
const REAUTH_INTERVAL_MS = 4 * 60 * 1000;
const REAUTH_RETRY_MS = 15 * 1000;
/** The socket waits for the token, so a request that hangs must end. */
const TOKEN_TIMEOUT_MS = 10 * 1000;

// Browsers can take many minutes to notice that the network is gone. The
// server answers pings without waking the room.
const PING_INTERVAL_MS = 30 * 1000;
const PONG_TIMEOUT_MS = 10 * 1000;

/** How often to ask again after the app refused to give a token. */
const PAUSE_MS = 60 * 1000;

/**
 * Logs the connection's lifecycle in development. Never pass it tokens, URLs
 * (they hold the token), messages or whole errors.
 */
export function debugRealtime(message: string, details?: object) {
  if (process.env.NODE_ENV !== "development") return;
  console.debug(`[realtime] ${message}`, details ?? "");
}

/** Trying again right away won't help: signed out, or no workspace selected. */
function isRefused(error: unknown) {
  return (
    error instanceof ORPCError &&
    (error.code === "UNAUTHORIZED" || error.code === "FORBIDDEN")
  );
}

/** An error as it may be logged: its code or type only. */
function errorType(error: unknown) {
  if (error instanceof ORPCError) return error.code;
  return error instanceof Error ? error.name : "unknown";
}

/**
 * Connects to the workspace's room and stays connected until the returned
 * function is called: it reconnects by itself, whatever closed the connection.
 */
export function connectRealtime({
  host,
  workspaceId,
  onStatus,
  onMessage,
}: {
  host: string;
  workspaceId: string;
  onStatus: (status: RealtimeStatus) => void;
  onMessage: (data: unknown) => void;
}) {
  let isStopped = false;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let reauthTimer: ReturnType<typeof setTimeout> | undefined;
  let pingTimer: ReturnType<typeof setInterval> | undefined;
  let pongTimer: ReturnType<typeof setTimeout> | undefined;

  /** Stops the timers that belong to one open connection. */
  function clearConnectionTimers() {
    clearTimeout(reauthTimer);
    clearInterval(pingTimer);
    clearTimeout(pongTimer);
    pongTimer = undefined;
  }

  /** Closes the connection, and tries again later or when the tab gets focus. */
  function pause(reason: string) {
    if (isStopped) return;
    debugRealtime("paused", { reason });
    clearConnectionTimers();
    socket.close();
    onStatus("disabled");
    clearTimeout(pauseTimer);
    pauseTimer = setTimeout(resume, PAUSE_MS);
  }

  function resume() {
    clearTimeout(pauseTimer);
    pauseTimer = undefined;
    debugRealtime("resuming");
    socket.reconnect();
  }

  /** A new token, or null after pausing because there is none to get. */
  async function fetchToken() {
    try {
      const result = await client.realtime.token(undefined, {
        signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
      });
      if (result?.room === workspaceId) return result.token;
      // Another room: the session has switched workspaces in another tab, so
      // this page's can't be joined until it switches back.
      pause(
        result
          ? "the session is in another workspace"
          : "realtime is not configured on the app's server",
      );
    } catch (error) {
      debugRealtime("token request failed", { error: errorType(error) });
      if (!isRefused(error)) throw error;
      pause("the app refused to give a token");
    }
    return null;
  }

  /** Renews the connection with a new token, before its current one expires. */
  async function reauth() {
    let token: string | null = null;
    let nextDelay = REAUTH_INTERVAL_MS;
    try {
      token = await fetchToken();
    } catch {
      nextDelay = REAUTH_RETRY_MS;
    }
    // While closed, the socket would queue the message. Reconnecting uses a
    // new token anyway, and starts the timer again.
    if (socket.readyState !== WebSocket.OPEN) return;
    if (token) {
      const message: ReauthMessage = { type: "reauth", token };
      socket.send(JSON.stringify(message));
      debugRealtime("reauth sent");
    }
    clearTimeout(reauthTimer);
    reauthTimer = setTimeout(reauth, nextDelay);
  }

  /** Reconnects if the server doesn't answer: the connection is dead. */
  function ping() {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send("ping");
    pongTimer ??= setTimeout(() => {
      debugRealtime("no answer to ping, reconnecting");
      socket.reconnect();
    }, PONG_TIMEOUT_MS);
  }

  /** The tab or the network is back: don't wait for the next timer. */
  function wake() {
    if (pauseTimer !== undefined) resume();
    else ping();
  }

  debugRealtime("starting", { host });
  const socket = new PartySocket({
    host,
    party: "workspace-room",
    room: workspaceId,
    maxReconnectionDelay: 10_000,
    // Runs before every connection attempt: tokens live for minutes only. If
    // it throws, the socket tries again later.
    query: async () => {
      if (isStopped) return {};
      const token = await fetchToken();
      if (token && !isStopped) debugRealtime("connecting");
      return token ? { token } : {};
    },
  });

  socket.addEventListener("open", () => {
    debugRealtime("open");
    clearConnectionTimers();
    reauthTimer = setTimeout(reauth, REAUTH_INTERVAL_MS);
    pingTimer = setInterval(ping, PING_INTERVAL_MS);
    onStatus("connected");
  });
  // The socket reconnects by itself, unless it was paused or stopped.
  socket.addEventListener("close", ({ code, reason }) => {
    debugRealtime("closed", { code, reason });
    clearConnectionTimers();
    onStatus("connecting");
  });
  socket.addEventListener("message", ({ data }) => {
    // Any message shows that the connection works.
    clearTimeout(pongTimer);
    pongTimer = undefined;
    onMessage(data);
  });

  window.addEventListener("focus", wake);
  window.addEventListener("online", wake);

  return () => {
    isStopped = true;
    debugRealtime("stopped");
    window.removeEventListener("focus", wake);
    window.removeEventListener("online", wake);
    clearTimeout(pauseTimer);
    clearConnectionTimers();
    socket.close();
  };
}
