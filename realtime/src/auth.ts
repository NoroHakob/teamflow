import { jwtVerify } from "jose";
import { z } from "zod";

// Keep the token's shape in step with the app's lib/realtime.ts, which signs it.
// Never log tokens, the secret or the reason a token was rejected with its data.

const AUDIENCE = "teamflow-realtime";
const MAX_TOKEN_AGE_SECONDS = 5 * 60;
/** For small differences between the app's clock and this one. */
const CLOCK_TOLERANCE_SECONDS = 5;
const MIN_SECRET_LENGTH = 32;
const DEFAULT_ALLOWED_ORIGINS = "http://localhost:3000";

const claimsSchema = z.object({
  userId: z.string().min(1).max(128),
  workspaceId: z.string().min(1).max(128),
  name: z.string().max(200),
  avatar: z.string().max(1024).nullable(),
});

/** Who a connection belongs to. */
export type RealtimeUser = Omit<z.infer<typeof claimsSchema>, "workspaceId">;

/** The secret as bytes, or null if it's missing or too short: deny everything. */
function secretBytes(env: Cloudflare.Env) {
  const secret = env.REALTIME_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    console.error("[realtime] REALTIME_SECRET is missing or too short");
    return null;
  }
  return new TextEncoder().encode(secret);
}

/** The token's claims, or null if it isn't valid for any reason. */
export async function verifyToken(token: string, env: Cloudflare.Env) {
  const secret = secretBytes(env);
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
      audience: AUDIENCE,
      requiredClaims: ["exp", "iat"],
      // Also rejects a token that was signed with a later expiry.
      maxTokenAge: MAX_TOKEN_AGE_SECONDS,
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
    });
    return claimsSchema.parse(payload);
  } catch {
    return null;
  }
}

/** Whether the request carries the secret as its bearer token. */
export async function hasPublishSecret(request: Request, env: Cloudflare.Env) {
  const secret = secretBytes(env);
  if (!secret) return false;
  const header = request.headers.get("Authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  // Hashed first: timingSafeEqual needs equal lengths, and comparing those
  // would reveal the secret's.
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(given)),
    crypto.subtle.digest("SHA-256", secret),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/** Browsers always send Origin with an upgrade, so a missing one is refused. */
export function isAllowedOrigin(request: Request, env: Cloudflare.Env) {
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  return (env.ALLOWED_ORIGINS?.trim() || DEFAULT_ALLOWED_ORIGINS)
    .split(",")
    .map((allowed) => allowed.trim().replace(/\/$/, ""))
    .includes(origin);
}
