import { z } from "zod";

/** What a browser needs to connect; null while realtime isn't configured. */
export const realtimeTokenSchema = z
  .strictObject({
    /** Short-lived: fetch a new one for every connection. */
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
