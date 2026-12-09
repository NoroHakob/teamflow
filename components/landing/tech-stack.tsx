import Link from "next/link";
import {
  ArrowRight,
  KeyRound,
  Network,
  Shield,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import {
  SiNeon,
  SiNextdotjs,
  SiPrisma,
  SiReact,
  SiTailwindcss,
} from "react-icons/si";
import type { IconType } from "react-icons";

import { AnimatedGroup } from "@/components/landing/animated-group";

// Brand logos from Simple Icons (react-icons/si) where the installed version
// has one; otherwise a generic lucide icon. All monochrome via currentColor.
const stack: { name: string; icon: IconType | LucideIcon }[] = [
  { name: "Next.js", icon: SiNextdotjs },
  { name: "React", icon: SiReact },
  { name: "Tailwind CSS", icon: SiTailwindcss },
  { name: "Prisma", icon: SiPrisma },
  { name: "Neon", icon: SiNeon },
  { name: "Kinde", icon: KeyRound }, // no Simple Icons logo
  { name: "Arcjet", icon: Shield }, // no Simple Icons logo
  { name: "oRPC", icon: Network }, // no Simple Icons logo
  { name: "OpenAI", icon: Sparkles }, // SiOpenai not in react-icons 5.7.0
];

export function TechStack() {
  return (
    <AnimatedGroup delay={0.6} itemClassName="flex w-full flex-col items-center">
      <div className="mx-auto mt-20 w-full max-w-3xl md:mt-24">
        <p className="mb-8 text-center text-sm text-muted-foreground">
          Built with a modern, secure stack
        </p>

        <div className="group relative">
          <ul className="grid grid-cols-2 gap-x-12 gap-y-8 transition-all duration-500 group-hover:opacity-50 group-hover:blur-xs group-has-focus-visible:opacity-50 group-has-focus-visible:blur-xs sm:grid-cols-3">
            {stack.map(({ name, icon: Icon }) => (
              <li
                key={name}
                className="flex items-center justify-center gap-2 font-semibold tracking-tight text-muted-foreground"
              >
                <Icon className="size-5 shrink-0" aria-hidden />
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
