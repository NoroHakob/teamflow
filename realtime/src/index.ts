import { getServerByName, routePartykitRequest } from "partyserver";
import { z } from "zod";

import { hasPublishSecret, isAllowedOrigin } from "./auth";
import { verifySession } from "./session";
import { encodeUser, USER_HEADER } from "./workspace-room";

export { WorkspaceRoom } from "./workspace-room";

const MAX_BODY_BYTES = 32 * 1024;

// Kinde org codes look like org_1a2b3c.
const CONNECT_PATH = /^\/parties\/workspace-room\/[A-Za-z0-9_-]{1,128}$/;
const PUBLISH_PATH = /^\/publish\/([A-Za-z0-9_-]{1,128})$/;
/** The id PartySocket gives each socket. */
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const eventSchema = z.strictObject({
  type: z.string().regex(/^[a-zA-Z0-9._:-]{1,64}$/),
  payload: z.unknown(),
});

// One answer per status: why a request was refused is not revealed.
const unauthorized = () => new Response("Unauthorized", { status: 401 });
const forbidden = () => new Response("Forbidden", { status: 403 });
const notFound = () => new Response("Not found", { status: 404 });

/** Lets a browser connect to `room` if its token is for that workspace. */
async function authorizeConnection(
  request: Request,
  room: string,
  env: Cloudflare.Env,
) {
  if (!isAllowedOrigin(request, env)) return forbidden();

  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const claims = token ? await verifySession(token, env) : null;
  if (!claims) return unauthorized();

  const { workspaceId, ...user } = claims;
  if (workspaceId !== room) return forbidden();

  // PartyServer keeps the URL with the connection: the token must not be in it.
  url.searchParams.delete("token");
  const id = url.searchParams.get("_pk");
  if (id !== null && !UUID.test(id)) url.searchParams.delete("_pk");

  const authorized = new Request(url, request);
  // Replaces anything the client may have sent under this name.
  authorized.headers.set(USER_HEADER, encodeUser(user));
  return authorized;
}

/** The body as text, or null if it's too large; stops reading at the limit. */
async function readBody(request: Request) {
  if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) {
    return null;
  }
  if (!request.body) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of request.body as ReadableStream<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** Broadcasts an event from the app's server to a workspace's connections. */
async function handlePublish(
  request: Request,
  workspaceId: string,
  env: Cloudflare.Env,
) {
  if (!(await hasPublishSecret(request, env))) return unauthorized();
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "POST" },
    });
  }

  const body = await readBody(request);
  if (body === null) return new Response("Payload too large", { status: 413 });

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return new Response("Invalid event", { status: 400 });
  }
  const event = eventSchema.safeParse(json);
  if (!event.success) return new Response("Invalid event", { status: 400 });

  const room = await getServerByName(env.WorkspaceRoom, workspaceId);
  await room.publish(event.data);
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    const publish = PUBLISH_PATH.exec(pathname);
    if (publish) return handlePublish(request, publish[1], env);

    // Checked before routePartykitRequest, which logs the whole URL, with the
    // token, when it doesn't know the party.
    if (!CONNECT_PATH.test(pathname)) return notFound();
    const response = await routePartykitRequest(request, env, {
      onBeforeConnect: (req, { name }) => authorizeConnection(req, name, env),
      // Rooms only speak WebSocket.
      onBeforeRequest: notFound,
    });
    return response ?? notFound();
  },
} satisfies ExportedHandler<Cloudflare.Env>;
