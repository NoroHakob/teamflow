import { redirect } from "next/navigation";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import { LogoutLink } from "@kinde-oss/kinde-auth-nextjs/components";

import { Button } from "@/components/ui/button";

// Protected placeholder. proxy.ts already guards this route; we re-check on the
// server so the page never renders without a session.
export default async function WorkspacePage() {
  const { isAuthenticated, getUser } = getKindeServerSession();

  if (!(await isAuthenticated())) {
    redirect("/api/auth/login");
  }

  const user = await getUser();
  if (!user) {
    redirect("/api/auth/login");
  }

  return (
    // The layout's <main> is the scroll container; this fills it and centers.
    <section className="flex flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">
        Welcome, {user.given_name ?? "there"}
      </h1>
      {user.email && <p className="text-muted-foreground">{user.email}</p>}
      <Button asChild variant="outline">
        <LogoutLink>Log out</LogoutLink>
      </Button>
    </section>
  );
}
