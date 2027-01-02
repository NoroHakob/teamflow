import { decodeJwt } from "jose";

import { verifyToken, type RealtimeUser } from "./auth";

/** What a connection remembers: who it belongs to, and until when. */
export type Session = RealtimeUser & {
  /** When its token expires, in seconds since the epoch. */
  exp: number;
};

/**
 * The token's claims with its expiry, or null if it isn't valid. Used both to
 * connect and to renew a connection, so the checks are the same.
 */
export async function verifySession(token: string, env: Cloudflare.Env) {
  const claims = await verifyToken(token, env);
  if (!claims) return null;
  // Only decoded here: verifyToken has checked this token, and requires exp.
  const { exp } = decodeJwt(token);
  return exp === undefined ? null : { ...claims, exp };
}
