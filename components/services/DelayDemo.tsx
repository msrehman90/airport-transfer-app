"use client";

import { motion } from "framer-motion";
import { Car, Plane } from "lucide-react";
import { useState } from "react";
import { FLIGHT_ADJUST_THRESHOLD_MINUTES } from "@/lib/config";

const LANDING = 18 * 60; // 6:00 PM
const MAX_DELAY = 120;

function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Drag the slider to see how a late flight moves the pickup (same rule as the live flight check). */
export function DelayDemo() {
  const [delay, setDelay] = useState(45);
  const moved = delay > FLIGHT_ADJUST_THRESHOLD_MINUTES;
  const landing = LANDING + delay;
  const pickup = moved ? landing : LANDING;
  const at = (minutes: number) => `${((minutes - LANDING) / MAX_DELAY) * 88 + 2}%`;

  return (
    <section className="grid gap-8 lg:grid-cols-[1fr_1.5fr] lg:items-center" aria-labelledby="delay-title">
      <div>
        <h2 id="delay-title" className="heading-lux text-4xl">What if my flight is late?</h2>
        <p className="mt-3 text-ivory-dim">
          Drag the slider to delay a 6:00 PM arrival. Once it slips by more than {FLIGHT_ADJUST_THRESHOLD_MINUTES} minutes, your
          pickup moves with it, at no charge.
        </p>
        <label htmlFor="delay" className="mt-6 block font-medium">
          Flight is {delay === 0 ? "on time" : `${delay} minutes late`}
        </label>
        <input id="delay" type="range" min={0} max={MAX_DELAY} step={5} value={delay} onChange={(e) => setDelay(Number(e.target.value))} className="mt-3 h-8 w-full accent-emerald-700" />
      </div>
      <div className="rounded-3xl bg-ink-2 px-5 py-8 sm:px-8">
        {[
          { icon: Plane, label: "Lands", time: landing, tone: "bg-brand" },
          { icon: Car, label: "Pickup", time: pickup, tone: "bg-brand-light" },
        ].map(({ icon: Icon, label, time, tone }) => (
          <div key={label} className="py-3">
            <p className="flex justify-between"><span className="text-ivory-dim">{label}</span><span className="text-xl font-semibold tabular-nums">{clock(time)}</span></p>
            <div className="relative mt-3 h-11">
              <div className="absolute inset-x-0 top-1/2 h-0.5 bg-line" />
              <motion.span
                className={`absolute top-0 grid h-11 w-11 place-items-center rounded-full text-white ${tone}`}
                initial={false}
                animate={{ left: at(time) }}
                transition={{ type: "spring", stiffness: 170, damping: 24 }}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </motion.span>
            </div>
          </div>
        ))}
        <p className="mt-3 text-sm text-ivory-dim" aria-live="polite">
          {moved ? "Your chauffeur has the new time." : "Small changes don't move the pickup. Your chauffeur is already there."}
        </p>
      </div>
    </section>
  );
}
