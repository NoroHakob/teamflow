import "server-only";

import { cache } from "react";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

// Must come before lib/orpc so `client` is the in-process server client.
import "@/lib/orpc.server";
import { client } from "@/lib/orpc";

import type { UserNavProps } from "../_components/user-nav";

// Layouts and pages of one request render in parallel and need the same data.
// cache() runs each call once per request, so the procedures (and their Arcjet
// checks) are not repeated for every segment.

export const getWorkspaces = cache(() => client.workspace.list());

/** Channels of the session's current workspace (creates "general" if none). */
export const getChannels = cache(() => client.channel.list());

/** Newest page of messages of a channel in the session's workspace. */
export const getMessages = cache((channelId: string) =>
  client.message.list({ channelId }),
);

/** Org code the session is signed in to, or null when the token has no org. */
export const getSessionWorkspaceId = cache(async () => {
  const organization = await getKindeServerSession().getOrganization();
  return organization?.orgCode ?? null;
});

type KindeUser = NonNullable<
  Awaited<ReturnType<ReturnType<typeof getKindeServerSession>["getUser"]>>
>;

/** What the rail's UserNav and the members list show for a Kinde user. */
export function toNavUser(user: KindeUser): UserNavProps {
  const email = user.email ?? "";
  const fullName = [user.given_name, user.family_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return {
    name: fullName || email || "User",
    email,
    picture: user.picture ?? null,
  };
}

/** The signed-in user as their messages show them (id, name, avatar). */
export type CurrentAuthor = {
  id: string;
  name: string;
  avatar: string | null;
};

/**
 * The signed-in user as message authors are shown, or null without a session.
 * The same name and picture message.create snapshots; for display only.
 */
export const getCurrentAuthor = cache(
  async (): Promise<CurrentAuthor | null> => {
    const user = await getKindeServerSession().getUser();
    if (!user) return null;
    const { name, picture } = toNavUser(user);
    return { id: user.id, name, avatar: picture };
  },
);

/** The signed-in user for display, or null without a session. */
export const getNavUser = cache(async () => {
  const user = await getKindeServerSession().getUser();
  return user ? toNavUser(user) : null;
});
