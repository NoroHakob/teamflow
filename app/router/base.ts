import { ORPCError, os as baseOs } from "@orpc/server";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

// Initial context every caller must provide: the RPC route handler passes the
// incoming request headers, the server-side client passes next/headers().
export type InitialContext = { headers: Headers };

export const os = baseOs.$context<InitialContext>();

export type AuthedUser = {
  id: string;
  email: string | null;
  given_name: string | null;
  family_name: string | null;
  picture: string | null;
};

// Reads the Kinde session from the request cookies (via next/headers).
// No session -> UNAUTHORIZED; otherwise exposes the user to the procedure.
export const requireAuth = os.middleware(async ({ next }) => {
  const { isAuthenticated, getUser } = getKindeServerSession();

  if (!(await isAuthenticated())) {
    throw new ORPCError("UNAUTHORIZED");
  }

  const kindeUser = await getUser();
  if (!kindeUser) {
    throw new ORPCError("UNAUTHORIZED");
  }

  const user: AuthedUser = {
    id: kindeUser.id,
    email: kindeUser.email ?? null,
    given_name: kindeUser.given_name ?? null,
    family_name: kindeUser.family_name ?? null,
    picture: kindeUser.picture ?? null,
  };

  return next({ context: { user } });
});

// Base for every procedure that needs a signed-in user.
export const authed = os.use(requireAuth);
