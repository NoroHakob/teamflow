import { Header } from "@/components/landing/header";

// Route groups are left out of the route literal: app/(marketing)/layout.tsx → "/".
export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      {children}
    </div>
  );
}
