import { z } from "zod";

/** What a browser needs to connect; null while realtime isn't configured. */
export const realtimeTokenSchema = z
  .strictObject({
    /** Short-lived: fetch a new one to connect, and to stay connected. */
    token: z.string(),
    /** Host of the realtime server, e.g. localhost:1999. */
    host: z.string(),
    /** The session's current workspace (Kinde org code). */
    room: z.string(),
  })
  .nullable();

export type RealtimeToken = z.infer<typeof realtimeTokenSchema>;

/** A message from the realtime server; each type defines its payload. */
export const realtimeEventSchema = z.object({
  type: z.string(),
  payload: z.unknown(),
});

export type RealtimeEvent = z.input<typeof realtimeEventSchema>;

// Presence and reauth are between the browser and the realtime server. Mirrors
// realtime/src/events.ts: keep them in step.

const presenceUserSchema = z.object({
  userId: z.string(),
  name: z.string(),
  avatar: z.string().nullable(),
});

const presenceChangeSchema = z.object({ userId: z.string() });

export const presenceEventSchema = z.discriminatedUnion("type", [
  /** Everyone online, sent to a new connection. */
  z.object({
    type: z.literal("presence:snapshot"),
    payload: z.object({ users: z.array(presenceUserSchema) }),
  }),
  /** A user's first connection opened. */
  z.object({
    type: z.literal("presence:join"),
    payload: presenceChangeSchema,
  }),
  /** A user's last connection closed. */
  z.object({
    type: z.literal("presence:leave"),
    payload: presenceChangeSchema,
  }),
]);

export type PresenceEvent = z.infer<typeof presenceEventSchema>;

/** Sent by the browser to renew its connection before the token expires. */
export type ReauthMessage = { type: "reauth"; token: string };
