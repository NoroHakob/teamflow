import { redirect } from "next/navigation";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

import { channelPath, workspacePath } from "@/lib/routes";

import { getChannels, getSessionWorkspaceId } from "./_lib/queries";

// Entry point (Kinde's post-login redirect): open the first channel of the
// session's current workspace. proxy.ts already guards this route; we re-check
// on the server so the page never renders without a session.
export default async function WorkspacePage() {
  const { isAuthenticated } = getKindeServerSession();

  if (!(await isAuthenticated())) {
    redirect("/api/auth/login");
  }

  const workspaceId = await getSessionWorkspaceId();

  if (workspaceId) {
    const { channels } = await getChannels();
    const firstChannel = channels[0];
    redirect(
      firstChannel
        ? channelPath(workspaceId, firstChannel.id)
        : workspacePath(workspaceId),
    );
  }

  // Signed in without a current organization. Not redirecting to a login for
  // some org here, which could loop; the rail lets them pick or create one.
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-2 overflow-y-auto px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">
        No workspace selected
      </h1>
      <p className="text-muted-foreground">
        Pick a workspace from the left, or create a new one.
      </p>
    </section>
  );
}
