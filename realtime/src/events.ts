import { z } from "zod";

// The messages this server and the browser exchange, besides the events the app
// publishes. Mirrored in the app's lib/schemas/realtime.ts: keep them in step.

/** An online user, as shown to the other members of the workspace. */
const presenceUserSchema = z.object({
  userId: z.string(),
  name: z.string(),
  avatar: z.string().nullable(),
});

export type PresenceUser = z.infer<typeof presenceUserSchema>;

const presenceChangeSchema = z.object({ userId: z.string() });

const presenceEventSchema = z.discriminatedUnion("type", [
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

/** The event as sent. Parsing drops every field that isn't in the schema. */
export function encodePresenceEvent(event: PresenceEvent) {
  return JSON.stringify(presenceEventSchema.parse(event));
}

/** Renews a connection before its token expires. */
const reauthMessageSchema = z.strictObject({
  type: z.literal("reauth"),
  token: z.string().min(1).max(8192),
});

/** The new token, or null if the message is anything but a reauth. */
export function parseReauthToken(message: unknown) {
  if (typeof message !== "string") return null;
  try {
    return reauthMessageSchema.safeParse(JSON.parse(message)).data?.token ?? null;
  } catch {
    return null;
  }
}
