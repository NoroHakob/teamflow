import { redirect } from "next/navigation";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

import { WorkspaceRail } from "./_components/workspace-rail";

// Dashboard shell: column 1 is the workspace rail, the rest is the route content.
// proxy.ts already guards /workspace; this is an extra server-side check so the
// shell never renders without a session.
export default async function WorkspaceLayout({
  children,
}: LayoutProps<"/workspace">) {
  const { isAuthenticated } = getKindeServerSession();

  if (!(await isAuthenticated())) {
    redirect("/api/auth/login");
  }

  return (
    <div className="flex h-svh w-full overflow-hidden">
      <WorkspaceRail />
      <main className="flex flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
