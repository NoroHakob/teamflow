import "server-only";

import { SignJWT } from "jose";

import type { RealtimeEvent } from "@/lib/schemas/realtime";

// The app's side of the realtime server in /realtime. Without its environment
// variables realtime is simply off: no tokens, and publishing does nothing.
// Never log tokens, the secret or event payloads.

// Keep the audience, claims and limits in step with realtime/src/auth.ts.
const AUDIENCE = "teamflow-realtime";
const TOKEN_LIFETIME = "5m";
const MIN_SECRET_LENGTH = 32;
const MAX_NAME_LENGTH = 200;
const MAX_AVATAR_LENGTH = 1024;

const PUBLISH_TIMEOUT_MS = 2000;

function realtimeSecret() {
  const secret = process.env.REALTIME_SECRET?.trim();
  if (!secret) return null;
  if (secret.length < MIN_SECRET_LENGTH) {
    console.error(
      `[realtime] REALTIME_SECRET must be at least ${MIN_SECRET_LENGTH} characters; realtime is off`,
    );
    return null;
  }
  return secret;
}

/** Host browsers connect to, or null if not configured. */
export function realtimeHost() {
  return process.env.NEXT_PUBLIC_REALTIME_HOST?.trim() || null;
}

/**
 * A token to connect to the workspace's room, or null if realtime is off. The
 * caller must have checked that the user belongs to the workspace.
 */
export async function signRealtimeToken({
  userId,
  workspaceId,
  name,
  avatar,
}: {
  userId: string;
  workspaceId: string;
  name: string;
  avatar: string | null;
}) {
  const secret = realtimeSecret();
  if (!secret) return null;
  return new SignJWT({
    userId,
    workspaceId,
    name: name.slice(0, MAX_NAME_LENGTH),
    avatar: avatar && avatar.length <= MAX_AVATAR_LENGTH ? avatar : null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(TOKEN_LIFETIME)
    .sign(new TextEncoder().encode(secret));
}

/**
 * Sends an event to everyone connected to the workspace. Never throws: the
 * change it announces is already saved, so a failure is only logged.
 */
export async function publishRealtime(
  workspaceId: string,
  event: RealtimeEvent,
): Promise<void> {
  const url = process.env.REALTIME_URL?.trim();
  const secret = realtimeSecret();
  if (!url || !secret) return;

  let status: number | string;
  try {
    const response = await fetch(
      new URL(`/publish/${encodeURIComponent(workspaceId)}`, url),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
        cache: "no-store",
        signal: AbortSignal.timeout(PUBLISH_TIMEOUT_MS),
      },
    );
    if (response.ok) return;
    status = response.status;
  } catch (error) {
    status = error instanceof Error ? error.name : "unknown";
  }
  console.error(`[realtime] publishing ${event.type} failed, status: ${status}`);
}
