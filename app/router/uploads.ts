import "server-only";

import { db } from "@/lib/db";

// UploadThing doesn't record who uploaded a file, so we do: the upload route's
// onUploadComplete stores each key with its uploader. It only runs for a
// callback signed with our API key, so a row means the file exists.

/** Records an uploaded image; safe to repeat if the callback is retried. */
export async function recordUploadedImage(key: string, uploadedById: string) {
  await db.uploadedImage.upsert({
    where: { key },
    create: { key, uploadedById },
    update: {},
  });
}

/** Whether this user uploaded the image with this key. */
export async function isOwnUploadedImage(key: string, userId: string) {
  const image = await db.uploadedImage.findFirst({
    where: { key, uploadedById: userId },
    select: { key: true },
  });
  return image !== null;
}

let appId: string | null | undefined;

// The token is base64 JSON with the app id, as the SDK reads it. Never log it.
function uploadThingAppId() {
  if (appId !== undefined) return appId;
  appId = null;
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(process.env.UPLOADTHING_TOKEN ?? "", "base64").toString(
        "utf8",
      ),
    );
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "appId" in parsed &&
      typeof parsed.appId === "string" &&
      /^[a-z0-9]+$/i.test(parsed.appId)
    ) {
      appId = parsed.appId;
    }
  } catch {
    // Reported below.
  }
  if (!appId)
    console.error("[uploads] UPLOADTHING_TOKEN is missing or invalid");
  return appId;
}

/** Public URL of an uploaded file, as UploadThing serves it; null if unknown. */
export function imageUrlFor(key: string | null) {
  if (!key) return null;
  const id = uploadThingAppId();
  return id ? `https://${id}.ufs.sh/f/${encodeURIComponent(key)}` : null;
}
