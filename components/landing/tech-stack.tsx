import Link from "next/link";
import {
  ArrowRight,
  Atom,
  Cloud,
  Database,
  KeyRound,
  Network,
  Shield,
  Triangle,
  Wind,
  type LucideIcon,
} from "lucide-react";

import { AnimatedGroup } from "@/components/landing/animated-group";

// Generic lucide icons + text wordmarks only — no brand logo files.
const stack: { name: string; icon: LucideIcon }[] = [
  { name: "Next.js", icon: Triangle },
  { name: "React", icon: Atom },
  { name: "Tailwind CSS", icon: Wind },
  { name: "Prisma", icon: Database },
  { name: "Neon", icon: Cloud },
  { name: "Kinde", icon: KeyRound },
  { name: "Arcjet", icon: Shield },
  { name: "oRPC", icon: Network },
];

export function TechStack() {
  return (
    <AnimatedGroup delay={0.6} itemClassName="flex w-full flex-col items-center">
      <div className="mx-auto mt-20 w-full max-w-3xl md:mt-24">
        <p className="mb-8 text-center text-sm text-muted-foreground">
          Built with a modern, secure stack
        </p>

        <div className="group relative">
          <ul className="grid grid-cols-2 gap-x-12 gap-y-8 transition-all duration-500 group-hover:opacity-50 group-hover:blur-xs group-has-focus-visible:opacity-50 group-has-focus-visible:blur-xs sm:grid-cols-4">
            {stack.map(({ name, icon: Icon }) => (
              <li
                key={name}
                className="flex items-center justify-center gap-2 font-semibold tracking-tight text-muted-foreground"
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span>{name}</span>
              </li>
            ))}
          </ul>

          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Link
              href="#features"
              className="pointer-events-auto inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium text-foreground opacity-0 transition-opacity duration-500 outline-none group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Learn more about our stack
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </AnimatedGroup>
  );
}
