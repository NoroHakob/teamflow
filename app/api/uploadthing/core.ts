import { request } from "@arcjet/next";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";

import { messageProtection } from "@/lib/arcjet";
import { MESSAGE_IMAGE_MAX_SIZE } from "@/lib/schemas/message";
import { recordUploadedImage } from "@/app/router/uploads";

const f = createUploadthing();

// Keep in step with MESSAGE_IMAGE_TYPES, which the composer checks first.
const imageRule = {
  maxFileSize: MESSAGE_IMAGE_MAX_SIZE,
  maxFileCount: 1,
} as const;

// The same session check as requireAuth in app/router/base.ts.
async function requireUserId() {
  const { isAuthenticated, getUser } = getKindeServerSession();
  if (!(await isAuthenticated())) return null;
  const user = await getUser();
  return user?.id ?? null;
}

// Arcjet errors only carry a message; keep just the leading code, as the oRPC
// middlewares do.
function errorType(message: string) {
  return /^\[([a-z_]+)\]/.exec(message)?.[1] ?? "unknown";
}

export const uploadRouter = {
  messageImage: f(
    {
      "image/png": imageRule,
      "image/jpeg": imageRule,
      "image/webp": imageRule,
      "image/gif": imageRule,
    },
    // The client waits for onUploadComplete, so the key is recorded by the
    // time it can be sent with a message.
    { awaitServerData: true },
  )
    // Runs for the browser's upload request, never for UploadThing's callback.
    // Nothing the client sends is used: the metadata is only what we return.
    .middleware(async () => {
      const userId = await requireUserId();
      if (!userId) {
        throw new UploadThingError({
          code: "FORBIDDEN",
          message: "Please sign in again.",
        });
      }

      // Counts towards the chat limit, like sending a message. Cookies are left
      // out: they hold the Kinde session tokens.
      const { headers } = await request();
      const decision = await messageProtection.protect({ headers }, { userId });
      if (decision.isDenied()) {
        throw new UploadThingError({
          code: "FORBIDDEN",
          message: decision.reason.isRateLimit()
            ? "Too many uploads. Please wait and try again."
            : "Upload blocked.",
        });
      }
      // Fail open, as the oRPC middlewares do.
      if (decision.isErrored()) {
        const type = decision.reason.isError()
          ? errorType(decision.reason.message)
          : "unknown";
        console.error(`[arcjet] messageImage skipped, error type: ${type}`);
      }

      return { userId };
    })
    // Runs for UploadThing's callback, after the SDK verified its signature.
    // The metadata is what the middleware above returned for this upload.
    .onUploadComplete(async ({ metadata, file }) => {
      await recordUploadedImage(file.key, metadata.userId);
    }),
} satisfies FileRouter;

export type UploadRouter = typeof uploadRouter;
