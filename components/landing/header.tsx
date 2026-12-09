"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, MessageSquare, X } from "lucide-react";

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

export function Header() {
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
          : "border-b bg-background/70 backdrop-blur-lg supports-backdrop-filter:bg-background/60"
      )}
    >
      <div
        className={cn(
          "mx-auto border border-transparent transition-all duration-300",
          scrolled
            ? "mt-2 max-w-4xl rounded-2xl border-border bg-background/60 shadow-lg shadow-foreground/5 backdrop-blur-lg"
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
            className="flex items-center gap-2 font-semibold tracking-tight"
            onClick={() => setOpen(false)}
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <MessageSquare className="size-4" />
            </span>
            <span className="text-lg">TeamFlow</span>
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
            {/* TODO: wire Login / Sign Up / Get Started to Kinde auth */}
            {scrolled ? (
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link href="#">Get Started</Link>
              </Button>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Button asChild variant="outline" size="sm">
                  <Link href="#">Login</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="#">Sign Up</Link>
                </Button>
              </div>
            )}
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
            {/* TODO: wire Login / Sign Up / Get Started to Kinde auth */}
            <li className="mt-2 flex gap-2 sm:hidden">
              {scrolled ? (
                <Button asChild size="sm" className="flex-1">
                  <Link href="#">Get Started</Link>
                </Button>
              ) : (
                <>
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <Link href="#">Login</Link>
                  </Button>
                  <Button asChild size="sm" className="flex-1">
                    <Link href="#">Sign Up</Link>
                  </Button>
                </>
              )}
            </li>
          </ul>
        </div>
      </div>
    </header>
  );
}
