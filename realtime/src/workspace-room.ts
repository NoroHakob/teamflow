import {
  Server,
  type Connection,
  type ConnectionContext,
  type WSMessage,
} from "partyserver";

import {
  encodePresenceEvent,
  parseReauthToken,
  type PresenceEvent,
  type PresenceUser,
} from "./events";
import { verifySession, type Session } from "./session";

/** Set by the worker after it verified the token, never by the client. */
export const USER_HEADER = "x-realtime-user";

/** How long a connection outlives its token, for a renewal on its way. */
const EXPIRY_GRACE_MS = 5000;

/** Header values must be ASCII; names often aren't. */
export function encodeUser(user: Session) {
  return encodeURIComponent(JSON.stringify(user));
}

function decodeUser(header: string): Session {
  return JSON.parse(decodeURIComponent(header));
}

/** When to close a connection that wasn't renewed, in ms since the epoch. */
function deadline({ exp }: Pick<Session, "exp">) {
  return exp * 1000 + EXPIRY_GRACE_MS;
}

export type RealtimeEvent = { type: string; payload?: unknown };

/** One room per workspace, named by its id. Only the app can publish to it. */
export class WorkspaceRoom extends Server {
  // Connections stay open while the object is evicted from memory, so idle
  // rooms cost nothing. State must live on the connections, not in fields: a
  // user is online while an open connection has their session as its state.
  static options = { hibernate: true };

  onStart() {
    // Answered by the platform, without waking the object.
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
  }

  async onConnect(
    connection: Connection<Session>,
    { request }: ConnectionContext,
  ) {
    const header = request.headers.get(USER_HEADER);
    if (!header) {
      connection.close(1008, "Unauthorized");
      return;
    }
    const session = decodeUser(header);
    const wasOnline = this.isOnline(session.userId);
    connection.setState(session);

    connection.send(
      encodePresenceEvent({
        type: "presence:snapshot",
        payload: { users: this.onlineUsers() },
      }),
    );
    if (!wasOnline) {
      this.broadcastPresence({
        type: "presence:join",
        payload: { userId: session.userId },
      });
    }

    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null || alarm > deadline(session)) {
      await this.ctx.storage.setAlarm(deadline(session));
    }
  }

  async onMessage(connection: Connection<Session>, message: WSMessage) {
    if (message === "ping") {
      connection.send("pong");
      return;
    }
    const token = parseReauthToken(message);
    if (token === null) {
      // Anything else isn't from our app.
      this.disconnect(connection, "Messages are not accepted");
      return;
    }

    const renewed = await verifySession(token, this.env);
    // Read after the await: the connection may have been closed meanwhile.
    const session = connection.state;
    if (!session) return;
    if (
      !renewed ||
      renewed.workspaceId !== this.name ||
      renewed.userId !== session.userId ||
      deadline(session) <= Date.now()
    ) {
      this.disconnect(connection, "Unauthorized");
      return;
    }
    // The alarm stays at the old time, and moves itself when it goes off.
    connection.setState({ ...session, exp: renewed.exp });
  }

  onClose(connection: Connection<Session>) {
    this.leave(connection);
  }

  onError(connection: Connection<Session>) {
    console.error(`[realtime] connection error in ${this.name}`);
    this.disconnect(connection, "Connection error", 1011);
  }

  // PartyServer drops errors of sockets that are already closing, without
  // calling onError or onClose. They are gone all the same. Harmless if the
  // close is also reported: a connection leaves only once.
  async webSocketError(ws: WebSocket, error: unknown) {
    await super.webSocketError(ws, error);
    await this.webSocketClose(ws, 1006, "", false);
  }

  /** Closes the connections whose token expired without being renewed. */
  async onAlarm() {
    this.closeExpired();

    let next = Infinity;
    for (const { state } of this.getConnections<Session>()) {
      if (state) next = Math.min(next, deadline(state));
    }
    if (next !== Infinity) await this.ctx.storage.setAlarm(next);
  }

  /** Sends an event to everyone in the room. Called by the worker over RPC. */
  publish(event: RealtimeEvent) {
    // Alarms can be late: never send to a connection that should be closed.
    this.closeExpired();
    this.broadcast(JSON.stringify(event));
  }

  private closeExpired() {
    const now = Date.now();
    for (const connection of this.getConnections<Session>()) {
      if (connection.state && deadline(connection.state) <= now) {
        this.disconnect(connection, "Token expired");
      }
    }
  }

  /** Closes a connection. Doesn't wait for the client to confirm to say so. */
  private disconnect(
    connection: Connection<Session>,
    reason: string,
    code = 1008,
  ) {
    this.leave(connection);
    connection.close(code, reason);
  }

  /** Takes a connection out of presence. Does nothing the second time. */
  private leave(connection: Connection<Session>) {
    const session = connection.state;
    if (!session) return;
    connection.setState(null);
    if (!this.isOnline(session.userId)) {
      this.broadcastPresence({
        type: "presence:leave",
        payload: { userId: session.userId },
      });
    }
  }

  private isOnline(userId: string) {
    for (const { state } of this.getConnections<Session>()) {
      if (state?.userId === userId) return true;
    }
    return false;
  }

  /** Everyone online, once each however many tabs they have open. */
  private onlineUsers() {
    const users = new Map<string, PresenceUser>();
    for (const { state } of this.getConnections<Session>()) {
      if (state) users.set(state.userId, state);
    }
    return [...users.values()];
  }

  private broadcastPresence(event: PresenceEvent) {
    this.broadcast(encodePresenceEvent(event));
  }
}
