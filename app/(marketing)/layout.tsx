import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";

import { Header } from "@/components/landing/header";

// Route groups are left out of the route literal: app/(marketing)/layout.tsx → "/".
export default async function MarketingLayout({ children }: LayoutProps<"/">) {
  const { isAuthenticated } = getKindeServerSession();
  const authenticated = (await isAuthenticated()) ?? false;

  return (
    <div className="flex flex-1 flex-col">
      <Header isAuthenticated={authenticated} />
      {children}
    </div>
  );
}
