import { request } from "@arcjet/next";
import { ORPCError } from "@orpc/server";

import {
  aiProtection,
  inviteProtection,
  messageProtection,
  reactionProtection,
  readProtection,
  writeProtection,
} from "@/lib/arcjet";

import { os, type AuthedUser, type InitialContext } from "../base";

// Arcjet errors only carry a message. API failures start with a code, e.g.
// "[deadline_exceeded] ...": return just that, the rest may hold request data.
function errorType(message: string) {
  return /^\[([a-z_]+)\]/.exec(message)?.[1] ?? "unknown";
}

// Requiring `user` in the context makes it a type error to use these before
// requireAuth. Add them before .input(), so they also run before validation.
function protectWith(name: string, protection: typeof readProtection) {
  return os
    .$context<InitialContext & { user: AuthedUser }>()
    .middleware(async ({ context, next }) => {
      // request() reads next/headers, so it works for /rpc calls and for the
      // in-process client alike. Its cookies are left out on purpose: they hold
      // the Kinde session tokens and would be sent to Arcjet.
      const { headers } = await request();
      const decision = await protection.protect(
        { headers },
        { userId: context.user.id },
      );

      if (decision.isDenied()) {
        if (decision.reason.isRateLimit()) {
          throw new ORPCError("TOO_MANY_REQUESTS", {
            message: "Too many requests. Please wait and try again.",
          });
        }
        throw new ORPCError("FORBIDDEN", { message: "Request blocked." });
      }

      // Fail open: an Arcjet outage must not take the app down.
      if (decision.isErrored()) {
        const type = decision.reason.isError()
          ? errorType(decision.reason.message)
          : "unknown";
        console.error(`[arcjet] ${name} skipped, error type: ${type}`);
      }

      return next();
    });
}

// Use exactly one of these on every authed procedure.

/** Shield, bot detection and the read limit: for procedures that only read. */
export const securedRead = protectWith("securedRead", readProtection);

/** Shield, bot detection and the write limit: for procedures that change data. */
export const securedWrite = protectWith("securedWrite", writeProtection);

/** Shield, bot detection and the chat limit (30/min): for sending messages. */
export const securedMessage = protectWith("securedMessage", messageProtection);

/** Shield, bot detection and the reaction limit (60/min): for emoji reactions. */
export const securedReaction = protectWith(
  "securedReaction",
  reactionProtection,
);

/** Shield, bot detection and the invite limit (10/hour): for inviting members. */
export const securedInvite = protectWith("securedInvite", inviteProtection);

/** Shield, bot detection and the AI limit (10 per 10 min): for AI features. */
export const securedAI = protectWith("securedAI", aiProtection);
