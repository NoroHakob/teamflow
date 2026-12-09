"use client";

import * as React from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";

import { cn } from "@/lib/utils";

type AnimatedGroupProps = {
  children: React.ReactNode;
  className?: string;
  /** Classes applied to the wrapper around each child. */
  itemClassName?: string;
  /** Delay between children, in seconds. */
  stagger?: number;
  /** Delay before the first child starts, in seconds. */
  delay?: number;
};

const itemVariants: Variants = {
  hidden: { opacity: 0, filter: "blur(12px)", y: 12 },
  visible: { opacity: 1, filter: "blur(0px)", y: 0 },
};

/**
 * Fades, un-blurs and slides each child in, one after another.
 *
 * With prefers-reduced-motion the children are shown instantly. The initial
 * (hidden) state is the same either way, so server and client markup match
 * and hydration stays clean; only the transition timing differs.
 */
export function AnimatedGroup({
  children,
  className,
  itemClassName,
  stagger = 0.1,
  delay = 0,
}: AnimatedGroupProps) {
  const reduceMotion = useReducedMotion();

  const containerVariants: Variants = {
    hidden: {},
    visible: {
      transition: reduceMotion
        ? { staggerChildren: 0, delayChildren: 0 }
        : { staggerChildren: stagger, delayChildren: delay },
    },
  };

  const itemTransition = reduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, bounce: 0.25, duration: 0.9 };

  return (
    <motion.div
      className={className}
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {React.Children.map(children, (child) =>
        child == null || child === false ? null : (
          <motion.div
            className={cn(itemClassName)}
            variants={itemVariants}
            transition={itemTransition}
          >
            {child}
          </motion.div>
        )
      )}
    </motion.div>
  );
}
