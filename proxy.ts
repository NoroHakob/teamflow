import { withAuth } from "@kinde-oss/kinde-auth-nextjs/middleware";

// Next.js 16: `proxy.ts` replaces `middleware.ts`.
// Every matched route requires a Kinde session except the public paths below.
// - "/" is matched exactly by Kinde (not as a prefix), so only the landing page is public.
// - "/api/auth" (prefix) keeps all Kinde handler routes (login, register, callback,
//   logout, ...) reachable for logged-out visitors; each handles its own session logic.
// - "/api/uploadthing" (prefix) must accept UploadThing's upload-complete callbacks,
//   which carry no Kinde cookies. It is still protected by the route itself:
//   browser upload requests run our middleware (Kinde session + Arcjet limit),
//   callbacks are rejected unless their signature verifies with UPLOADTHING_TOKEN,
//   and GET only returns the route config (allowed file types and sizes).
export default withAuth({
  publicPaths: ["/", "/api/auth", "/api/uploadthing"],
  isReturnToCurrentPage: true,
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
  ],
};
