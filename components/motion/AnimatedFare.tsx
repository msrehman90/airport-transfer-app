"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import { formatUSD } from "@/lib/pricing";

/** Price that counts from the previous amount to the new one. */
export function AnimatedFare({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const from = previous.current;
    previous.current = value;
    if (reduce || from === value) {
      node.textContent = formatUSD(value);
      return;
    }
    const controls = animate(from, value, {
      duration: 0.5,
      ease: "easeOut",
      onUpdate: (v) => {
        node.textContent = formatUSD(Math.round(v));
      },
      onComplete: () => {
        node.textContent = formatUSD(value);
      },
    });
    return () => {
      controls.stop();
      node.textContent = formatUSD(value);
    };
  }, [value, reduce]);

  return (
    <span className={className}>
      <span className="sr-only">{formatUSD(value)}</span>
      <span ref={ref} aria-hidden className="tabular-nums" suppressHydrationWarning>
        {formatUSD(value)}
      </span>
    </span>
  );
}
