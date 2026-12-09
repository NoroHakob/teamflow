import * as React from "react";

import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
};

/**
 * TeamFlow app icon: a blue gradient rounded square with two overlapping
 * chat bubbles; the front bubble carries a "flow" wave.
 * Keep in sync with app/icon.svg.
 */
export function LogoMark({ className }: LogoProps) {
  // useId output can contain characters that break url(#id) references.
  const gradientId = `tf-logo-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="TeamFlow"
      className={cn("size-8 shrink-0", className)}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="0"
          y1="0"
          x2="32"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>

      {/* background */}
      <rect width="32" height="32" rx="7" fill={`url(#${gradientId})`} />

      {/* back bubble */}
      <path
        d="M15 6H23A4 4 0 0 1 27 10V14A4 4 0 0 1 24.5 17.7V21L21 18H15A4 4 0 0 1 11 14V10A4 4 0 0 1 15 6Z"
        fill="white"
        fillOpacity="0.55"
      />

      {/* front bubble, with a gradient outline that separates it from the back one */}
      <path
        d="M9.5 11H18A4 4 0 0 1 22 15V19A4 4 0 0 1 18 23H12.5L8.5 26.5V22.7A4 4 0 0 1 5.5 19V15A4 4 0 0 1 9.5 11Z"
        fill="white"
        stroke={`url(#${gradientId})`}
        strokeWidth="2"
        strokeLinejoin="round"
        paintOrder="stroke"
      />

      {/* flow wave */}
      <path
        d="M9 17.5C10.5 15.5 12 15.5 13.75 17S17 18.5 18.5 16.5"
        stroke="#1D4ED8"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** LogoMark + "TeamFlow" wordmark. */
export function Logo({ className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {/* the visible text already names the logo, so hide the mark from screen readers here */}
      <span aria-hidden className="contents">
        <LogoMark className="size-8" />
      </span>
      <span className="text-lg font-semibold tracking-tight">TeamFlow</span>
    </span>
  );
}
