import "server-only";

import arcjet, { detectBot, shield, slidingWindow } from "@arcjet/next";

// One client for the whole app, so the rule sets below share its decision cache.
// Arcjet never throws on a missing key: protect() returns an ERROR decision,
// which the middlewares log and let through.
const base = arcjet({
  key: process.env.ARCJET_KEY!,
  // Decisions are tracked per signed-in user rather than per IP, so people
  // behind the same office network don't share limits or blocks.
  characteristics: ["userId"],
  rules: [
    // Common web attacks.
    shield({ mode: "LIVE" }),
    // Automated clients; the empty list allows none.
    detectBot({ mode: "LIVE", allow: [] }),
  ],
});

// Each rule set is complete: call protect() on exactly one of them per
// procedure. A second call adds a round trip and counts the request twice.

/** Shield, bot detection and a generous limit, for reads. */
export const readProtection = base.withRule(
  slidingWindow({ mode: "LIVE", interval: "1m", max: 180 }),
);

/** Shield, bot detection and a strict limit, for writes. */
export const writeProtection = base.withRule(
  slidingWindow({ mode: "LIVE", interval: "10m", max: 5 }),
);

/** Shield, bot detection and a conversational limit, for sending chat messages. */
export const messageProtection = base.withRule(
  slidingWindow({ mode: "LIVE", interval: "1m", max: 30 }),
);

/** Shield, bot detection and a limit for quick clicks, for emoji reactions. */
export const reactionProtection = base.withRule(
  slidingWindow({ mode: "LIVE", interval: "1m", max: 60 }),
);

/** Shield, bot detection and an hourly limit, for inviting people. */
export const inviteProtection = base.withRule(
  slidingWindow({ mode: "LIVE", interval: "1h", max: 10 }),
);

/** Shield, bot detection and a strict limit, for AI calls: each costs money. */
export const aiProtection = base.withRule(
  slidingWindow({ mode: "LIVE", interval: "10m", max: 10 }),
);
