"use client";

import { motion } from "framer-motion";
import { useId, useRef, type KeyboardEvent } from "react";
import { cn } from "../ui";

export interface TabItem<T extends string> {
  id: T;
  label: string;
}

/**
 * Horizontally scrollable tabs with a sliding highlight.
 * Arrow keys, Home and End move between tabs.
 */
export function TabBar<T extends string>({
  items,
  value,
  onChange,
  label,
  panelId,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  panelId?: string;
  className?: string;
}) {
  const layoutId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  function select(index: number) {
    const item = items[(index + items.length) % items.length];
    onChange(item.id);
    const button = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[(index + items.length) % items.length];
    button?.focus();
    button?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const current = items.findIndex((i) => i.id === value);
    const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(next);
  }

  return (
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn("no-scrollbar flex gap-1 overflow-x-auto", className)}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={cn(
              "relative shrink-0 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium transition-colors",
              active ? "text-white" : "text-ivory-dim hover:text-ivory",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-brand"
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              />
            )}
            <span className="relative">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
