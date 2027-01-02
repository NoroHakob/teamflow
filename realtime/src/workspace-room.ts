import {
  Server,
  type Connection,
  type ConnectionContext,
  type WSMessage,
} from "partyserver";

import type { RealtimeUser } from "./auth";

/** Set by the worker after it verified the token, never by the client. */
export const USER_HEADER = "x-realtime-user";

/** Header values must be ASCII; names often aren't. */
export function encodeUser(user: RealtimeUser) {
  return encodeURIComponent(JSON.stringify(user));
}

function decodeUser(header: string): RealtimeUser {
  return JSON.parse(decodeURIComponent(header));
}

export type RealtimeEvent = { type: string; payload?: unknown };

/** One room per workspace, named by its id. Only the app can publish to it. */
export class WorkspaceRoom extends Server {
  // Connections stay open while the object is evicted from memory, so idle
  // rooms cost nothing. State must live on the connections, not in fields.
  static options = { hibernate: true };

  onStart() {
    // Answered by the platform, without waking the object.
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
  }

  onConnect(connection: Connection<RealtimeUser>, { request }: ConnectionContext) {
    const header = request.headers.get(USER_HEADER);
    if (!header) {
      connection.close(1008, "Unauthorized");
      return;
    }
    connection.setState(decodeUser(header));
  }

  onMessage(connection: Connection<RealtimeUser>, message: WSMessage) {
    if (message === "ping") {
      connection.send("pong");
      return;
    }
    // Clients only listen: anything else isn't from our app.
    connection.close(1008, "Messages are not accepted");
  }

  onError(connection: Connection<RealtimeUser>) {
    console.error(`[realtime] connection error in ${this.name}`);
    connection.close(1011, "Connection error");
  }

  /** Sends an event to everyone in the room. Called by the worker over RPC. */
  publish(event: RealtimeEvent) {
    this.broadcast(JSON.stringify(event));
  }
}
