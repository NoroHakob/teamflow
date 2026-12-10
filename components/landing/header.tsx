"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import {
  LoginLink,
  LogoutLink,
  RegisterLink,
} from "@kinde-oss/kinde-auth-nextjs/components";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

const navLinks = [
  { label: "Features", href: "#features" },
  { label: "Solution", href: "#solution" },
  { label: "Pricing", href: "#pricing" },
  { label: "About", href: "#about" },
];

const SCROLL_THRESHOLD = 20;

type HeaderProps = {
  isAuthenticated: boolean;
};

type AuthActionsProps = {
  isAuthenticated: boolean;
  compact: boolean;
  buttonClassName?: string;
};

// Logged in: "Go to workspace" + "Log out", collapsing to just "Go to workspace"
// when the header is compact. Logged out: Login + Sign Up, or a ghost Login +
// "Get Started" (register) when compact.
function AuthActions({ isAuthenticated, compact, buttonClassName }: AuthActionsProps) {
  if (isAuthenticated) {
    return (
      <>
        <Button asChild size="sm" className={buttonClassName}>
          <Link href="/workspace">Go to workspace</Link>
        </Button>
        {!compact && (
          <Button asChild variant="outline" size="sm" className={buttonClassName}>
            <LogoutLink>Log out</LogoutLink>
          </Button>
        )}
      </>
    );
  }

  if (compact) {
    return (
      <>
        <Button asChild variant="ghost" size="sm" className={buttonClassName}>
          <LoginLink>Login</LoginLink>
        </Button>
        <Button asChild size="sm" className={buttonClassName}>
          <RegisterLink>Get Started</RegisterLink>
        </Button>
      </>
    );
  }

  return (
    <>
      <Button asChild variant="outline" size="sm" className={buttonClassName}>
        <LoginLink>Login</LoginLink>
      </Button>
      <Button asChild size="sm" className={buttonClassName}>
        <RegisterLink>Sign Up</RegisterLink>
      </Button>
    </>
  );
}

export function Header({ isAuthenticated }: HeaderProps) {
  const [open, setOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > SCROLL_THRESHOLD);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full transition-all duration-300",
        scrolled
          ? "border-b border-transparent px-3"
          : "border-b bg-background/70 backdrop-blur-lg supports-backdrop-filter:bg-background/60 dark:border-white/10 dark:bg-[oklch(0.2_0.05_262/0.6)] dark:supports-backdrop-filter:bg-[oklch(0.2_0.05_262/0.6)]"
      )}
    >
      <div
        className={cn(
          "mx-auto border border-transparent transition-all duration-300",
          scrolled
            ? "mt-2 max-w-4xl rounded-2xl border-border bg-background/60 shadow-lg shadow-foreground/5 backdrop-blur-lg dark:bg-[oklch(0.2_0.05_262/0.6)]"
            : "max-w-6xl"
        )}
      >
        <nav
          className={cn(
            "flex items-center justify-between gap-4 px-4 transition-all duration-300 sm:px-6",
            scrolled ? "h-14" : "h-16"
          )}
        >
          <Link
            href="/"
            aria-label="TeamFlow home"
            className="flex items-center"
            onClick={() => setOpen(false)}
          >
            <Logo />
          </Link>

          <ul className="hidden items-center gap-8 text-sm md:flex">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2">
            <ModeToggle />
            <div className="hidden items-center gap-2 sm:flex">
              <AuthActions isAuthenticated={isAuthenticated} compact={scrolled} />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X /> : <Menu />}
            </Button>
          </div>
        </nav>

        <div
          id="mobile-menu"
          className={cn("border-t md:hidden", open ? "block" : "hidden")}
        >
          <ul className="flex flex-col gap-1 px-4 py-4 sm:px-6">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="block rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="mt-2 flex gap-2 sm:hidden">
              <AuthActions
                isAuthenticated={isAuthenticated}
                compact={scrolled}
                buttonClassName="flex-1"
              />
            </li>
          </ul>
        </div>
      </div>
    </header>
  );
}
