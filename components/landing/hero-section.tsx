import Link from "next/link";
import { ArrowRight, Hash, Sparkles } from "lucide-react";
import { RegisterLink } from "@kinde-oss/kinde-auth-nextjs/components";

import { AnimatedGroup } from "@/components/landing/animated-group";
import { TechStack } from "@/components/landing/tech-stack";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const channels = [
  { name: "general", active: false },
  { name: "product", active: true },
  { name: "design", active: false },
  { name: "engineering", active: false },
];

const messages = [
  {
    initials: "AK",
    name: "Alex Kim",
    time: "9:41 AM",
    text: "Pushed the new onboarding flow to staging — can someone sanity-check the empty states?",
  },
  {
    initials: "MR",
    name: "Maria Ruiz",
    time: "9:43 AM",
    text: "On it. Also left notes on the pricing copy in the thread.",
  },
  {
    initials: "AI",
    name: "TeamFlow AI",
    time: "9:44 AM",
    text: "Summary: onboarding is on staging, Maria is reviewing empty states, and pricing copy has 3 open comments.",
    ai: true,
  },
];

// Deterministic star field: positions come from a low-discrepancy sequence
// (golden-ratio / plastic-number steps), so server and client render the same
// markup. No Math.random.
const stars = Array.from({ length: 56 }, (_, i) => {
  const n = i + 1;
  const x = (n * 0.6180339887) % 1;
  const y = (n * 0.7548776662) % 1;
  return {
    left: `${(x * 100).toFixed(2)}%`,
    top: `${(y * 75).toFixed(2)}%`,
    size: n % 7 === 0 ? 2 : n % 3 === 0 ? 1.5 : 1,
    opacity: [0.35, 0.55, 0.8, 0.45][n % 4],
  };
});

function NightSky() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 hidden mask-b-from-35% mask-b-to-90% dark:block"
    >
      {/* sky gradients: deep navy glow at the top fading into the page background */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: [
            "radial-gradient(ellipse 80% 55% at 50% -10%, oklch(0.42 0.12 262 / 0.55), transparent 70%)",
            "radial-gradient(ellipse 45% 35% at 15% 10%, oklch(0.35 0.1 280 / 0.35), transparent 70%)",
            "radial-gradient(ellipse 45% 35% at 85% 15%, oklch(0.35 0.09 240 / 0.3), transparent 70%)",
            "linear-gradient(to bottom, oklch(0.2 0.05 262), var(--background))",
          ].join(", "),
        }}
      />
      {/* stars */}
      {stars.map((star, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-foreground"
          style={{
            left: star.left,
            top: star.top,
            width: star.size,
            height: star.size,
            opacity: star.opacity,
          }}
        />
      ))}
    </div>
  );
}

export function HeroSection() {
  return (
    <section className="relative isolate overflow-hidden">
      <NightSky />
      <div className="mx-auto max-w-6xl px-4 pt-16 pb-20 text-center sm:px-6 md:pt-24 md:pb-28">
        <AnimatedGroup
          className="flex flex-col items-center"
          itemClassName="flex w-full flex-col items-center"
        >
          <Link
            href="#features"
            className="group mb-8 inline-flex items-center gap-2 rounded-full border bg-muted/50 py-1 pr-2 pl-4 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            <span>Introducing AI-powered workspaces</span>
            <span className="flex size-6 items-center justify-center rounded-full bg-background">
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>

          <h1 className="max-w-4xl text-5xl font-semibold tracking-tight text-balance md:text-7xl">
            Team communication, reimagined with AI
          </h1>

          <p className="mt-6 max-w-2xl text-lg text-balance text-muted-foreground">
            TeamFlow brings your team&apos;s channels, threads and files into one
            secure workspace — with AI that summarizes, drafts and keeps everyone
            in sync.
          </p>

          <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="px-5">
              <RegisterLink>Start Building</RegisterLink>
            </Button>
            {/* TODO: point to a real demo route */}
            <Button asChild variant="ghost" size="lg" className="px-5">
              <Link href="#">Request a demo</Link>
            </Button>
          </div>

          <AppPreview />
        </AnimatedGroup>

        <TechStack />
      </div>
    </section>
  );
}

function AppPreview() {
  return (
    <div className="relative isolate mt-16 w-full max-w-5xl md:mt-20">
      {/* glow */}
      <div
        aria-hidden
        className="absolute -inset-x-8 -top-12 -bottom-8 -z-10 rounded-[3rem] bg-linear-to-b from-primary/20 via-primary/5 to-transparent opacity-80 blur-3xl"
      />

      <div className="overflow-hidden rounded-2xl border bg-card text-left text-card-foreground shadow-2xl shadow-foreground/5 ring-1 ring-foreground/5">
        {/* window chrome */}
        <div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-3">
          <span className="size-2.5 rounded-full bg-muted-foreground/30" />
          <span className="size-2.5 rounded-full bg-muted-foreground/30" />
          <span className="size-2.5 rounded-full bg-muted-foreground/30" />
          <span className="ml-3 text-xs text-muted-foreground">
            teamflow.app / acme
          </span>
        </div>

        <div className="flex min-h-88">
          {/* sidebar */}
          <aside className="hidden w-52 shrink-0 flex-col gap-1 border-r bg-muted/30 p-3 sm:flex">
            <div className="mb-3 px-2 text-sm font-semibold">Acme Inc.</div>
            <div className="px-2 pb-1 text-xs font-medium text-muted-foreground uppercase">
              Channels
            </div>
            {channels.map((channel) => (
              <div
                key={channel.name}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm",
                  channel.active
                    ? "bg-accent font-medium text-accent-foreground"
                    : "text-muted-foreground"
                )}
              >
                <Hash className="size-3.5" />
                {channel.name}
              </div>
            ))}
          </aside>

          {/* main */}
          <div className="flex flex-1 flex-col">
            <div className="flex items-center gap-1.5 border-b px-4 py-3 text-sm font-medium sm:px-5">
              <Hash className="size-4 text-muted-foreground" />
              product
            </div>

            <div className="flex flex-1 flex-col gap-5 p-4 sm:p-5">
              {messages.map((message) => (
                <div key={message.name} className="flex gap-3">
                  <div
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium",
                      message.ai
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    )}
                  >
                    {message.ai ? <Sparkles className="size-4" /> : message.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-medium">{message.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {message.time}
                      </span>
                    </div>
                    <div
                      className={cn(
                        "mt-1 inline-block rounded-xl rounded-tl-sm px-3 py-2 text-sm",
                        message.ai
                          ? "border border-primary/20 bg-primary/5"
                          : "bg-muted"
                      )}
                    >
                      {message.text}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t p-3 sm:p-4">
              <div className="rounded-lg border bg-background px-3 py-2 text-sm text-muted-foreground">
                Message #product
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
