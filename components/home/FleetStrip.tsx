"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { VEHICLE_CLASSES, VEHICLE_PHOTOS } from "@/lib/config";
import { formatUSD } from "@/lib/pricing";
import { Photo } from "../Photo";

/** Sideways-scrolling row of the most-booked vehicles. Each one opens on the Fleet page. */
export function FleetStrip() {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (direction: 1 | -1) =>
    ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.7, behavior: "smooth" });

  return (
    <section className="bg-ink-2 py-10" aria-labelledby="strip-title">
      <div className="container-lux mb-5 flex items-center justify-between gap-4">
        <h2 id="strip-title" className="heading-lux text-3xl sm:text-4xl">Most booked</h2>
        <div className="flex items-center gap-2">
          <Link href="/fleet" className="mr-2 text-sm font-semibold text-brand-light hover:underline">See the full fleet</Link>
          <button type="button" aria-label="Scroll back" onClick={() => scroll(-1)} className="rounded-full border border-line bg-white p-2.5 hover:border-brand">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Scroll forward" onClick={() => scroll(1)} className="rounded-full border border-line bg-white p-2.5 hover:border-brand">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div ref={ref} className="no-scrollbar strip-pad flex snap-x snap-proximity gap-4 overflow-x-auto">
        {VEHICLE_CLASSES.filter((v) => v.popular).map((v) => (
          <Link key={v.slug} href={`/fleet?vehicle=${v.slug}`} className="group relative aspect-[4/3] w-[78vw] max-w-sm shrink-0 snap-start overflow-hidden rounded-2xl sm:w-96">
            <Photo photo={VEHICLE_PHOTOS[v.slug]} sizes="24rem" className="transition-transform duration-500 group-hover:scale-105" />
            <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/80 to-transparent p-4 pt-16 text-white">
              <span className="font-serif text-2xl">{v.name}</span>
              <span className="whitespace-nowrap text-sm">{formatUSD(v.hourlyRate)} an hour</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
