"use client";

import type { ComponentProps } from "react";
import { LogoutLink, PortalLink } from "@kinde-oss/kinde-auth-nextjs/components";
import { CreditCard, LogOut, Monitor, Moon, Sun, User } from "lucide-react";
import { useTheme } from "next-themes";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type UserNavProps = {
  name: string;
  email: string;
  picture: string | null;
};

// "Jane Doe" → "JD", "jane@acme.com" → "J"
export function initialsFor(name: string) {
  const words = name.includes("@") ? [name] : name.trim().split(/\s+/);
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

// PortalLink's `subNav` is Kinde's `PortalPage` string enum, which the Next.js
// SDK (2.13.3) does not re-export. These are its documented values; the
// /api/auth/portal handler ignores anything that isn't a valid PortalPage.
type PortalSubNav = NonNullable<ComponentProps<typeof PortalLink>["subNav"]>;
const PORTAL_PROFILE = "profile" as PortalSubNav;
const PORTAL_PLAN_DETAILS = "plan_details" as PortalSubNav;

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

// User data comes from the server layout; nothing is fetched on the client.
export function UserNav({ name, email, picture }: UserNavProps) {
  const { setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Open user menu"
          className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
        >
          <Avatar className="size-10 rounded-xl after:rounded-xl">
            {picture && (
              <AvatarImage src={picture} alt={name} className="rounded-xl" />
            )}
            <AvatarFallback className="rounded-xl bg-sidebar-accent font-semibold text-sidebar-accent-foreground">
              {initialsFor(name)}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent side="right" align="end" sideOffset={8} className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate text-sm font-medium text-foreground">
            {name}
          </span>
          <span className="truncate text-xs font-normal text-muted-foreground">
            {email}
          </span>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <PortalLink subNav={PORTAL_PROFILE}>
              <User />
              Account
            </PortalLink>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <PortalLink subNav={PORTAL_PLAN_DETAILS}>
              <CreditCard />
              Billing
            </PortalLink>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          {THEMES.map(({ value, label, icon: Icon }) => (
            <DropdownMenuItem key={value} onSelect={() => setTheme(value)}>
              <Icon />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <LogoutLink>
            <LogOut />
            Log out
          </LogoutLink>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
