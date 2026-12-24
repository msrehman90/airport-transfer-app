"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Briefcase, ChevronLeft, ChevronRight, Clock, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { VEHICLE_CATEGORIES, VEHICLE_CLASSES, VEHICLE_PHOTOS, type VehicleCategory, type VehicleSlug } from "@/lib/config";
import { AnimatedFare } from "../motion/AnimatedFare";
import { TabBar } from "../motion/TabBar";
import { Photo } from "../Photo";
import { ButtonLink, cn } from "../ui";

type Filter = VehicleCategory | "all";

const slide = {
  enter: (direction: number) => ({ x: `${direction * 100}%` }),
  center: { x: 0 },
  exit: (direction: number) => ({ x: `${direction * -100}%` }),
};

/** One vehicle on stage at a time, with category tabs and a sideways-scrolling picker. */
export function FleetShowcase({ initial }: { initial: VehicleSlug }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [slug, setSlug] = useState<VehicleSlug>(initial);
  const [direction, setDirection] = useState(1);
  const pickerRef = useRef<HTMLDivElement>(null);

  const list = VEHICLE_CLASSES.filter((v) => filter === "all" || v.category === filter);
  const index = Math.max(0, list.findIndex((v) => v.slug === slug));
  const vehicle = list[index];

  function show(next: VehicleSlug, dir: number) {
    if (next === slug) return;
    setDirection(dir);
    setSlug(next);
    window.history.replaceState(null, "", `/fleet?vehicle=${next}`);
  }

  function step(dir: 1 | -1) {
    show(list[(index + dir + list.length) % list.length].slug, dir);
  }

  function changeFilter(next: Filter) {
    setFilter(next);
    const inNext = VEHICLE_CLASSES.filter((v) => next === "all" || v.category === next);
    if (!inNext.some((v) => v.slug === slug)) show(inNext[0].slug, 1);
  }

  // Keep the chosen thumbnail in view without moving the page itself.
  useEffect(() => {
    const picker = pickerRef.current;
    const item = picker?.querySelector<HTMLElement>(`[data-slug="${slug}"]`);
    if (picker && item) {
      picker.scrollTo({ left: item.offsetLeft - picker.clientWidth / 2 + item.clientWidth / 2, behavior: "smooth" });
    }
  }, [slug, filter]);

  return (
    <div>
      <TabBar
        label="Vehicle type"
        panelId="fleet-stage"
        items={[{ id: "all" as Filter, label: "All vehicles" }, ...VEHICLE_CATEGORIES.map((c) => ({ id: c.id as Filter, label: c.label }))]}
        value={filter}
        onChange={changeFilter}
      />

      <div id="fleet-stage" role="tabpanel" className="mt-5 grid gap-6 lg:grid-cols-[1.7fr_1fr] lg:gap-10">
        <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-brand lg:aspect-auto lg:min-h-[27rem]">
          <AnimatePresence initial={false} custom={direction}>
            <motion.div
              key={vehicle.slug}
              custom={direction}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.2}
              onDragEnd={(_, info) => {
                if (info.offset.x < -70) step(1);
                else if (info.offset.x > 70) step(-1);
              }}
              className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing [&_img]:pointer-events-none"
            >
              <Photo photo={VEHICLE_PHOTOS[vehicle.slug]} sizes="(min-width: 1024px) 60vw, 100vw" priority />
            </motion.div>
          </AnimatePresence>
          <div className="absolute bottom-4 right-4 flex gap-2">
            <button type="button" aria-label="Previous vehicle" onClick={() => step(-1)} className="rounded-full bg-white p-3 text-ivory shadow-md hover:bg-ink-2">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Next vehicle" onClick={() => step(1)} className="rounded-full bg-white p-3 text-ivory shadow-md hover:bg-ink-2">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col" aria-live="polite">
          <h2 className="heading-lux text-4xl sm:text-5xl">{vehicle.name}</h2>
          <p className="mt-3 text-ivory-dim">{vehicle.description}</p>
          <p className="mt-2 text-sm text-muted">{vehicle.exampleModels}</p>
          <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
            <div className="flex items-center justify-between py-3">
              <dt className="flex items-center gap-2 text-ivory-dim"><Users className="h-4 w-4" /> Passengers</dt>
              <dd className="font-semibold">Up to {vehicle.maxPassengers}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="flex items-center gap-2 text-ivory-dim"><Briefcase className="h-4 w-4" /> Suitcases</dt>
              <dd className="font-semibold">Up to {vehicle.maxLuggage}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="flex items-center gap-2 text-ivory-dim"><Clock className="h-4 w-4" /> Hourly minimum</dt>
              <dd className="font-semibold">{vehicle.minHours} hours</dd>
            </div>
          </dl>
          <p className="mt-6">
            <AnimatedFare value={vehicle.hourlyRate} className="font-serif text-5xl" />
            <span className="ml-2 text-ivory-dim">an hour</span>
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href={`/book?vehicle=${vehicle.slug}`} size="lg">Book this vehicle</ButtonLink>
            <ButtonLink href={`/rates?vehicle=${vehicle.slug}`} size="lg" variant="outline">Airport rates</ButtonLink>
          </div>
        </div>
      </div>

      <div ref={pickerRef} className="no-scrollbar relative mt-6 flex snap-x gap-3 overflow-x-auto p-1" aria-label="Choose a vehicle" role="group">
        {list.map((v, i) => (
          <button
            key={v.slug}
            data-slug={v.slug}
            type="button"
            aria-pressed={v.slug === vehicle.slug}
            onClick={() => show(v.slug, i > index ? 1 : -1)}
            className={cn(
              "w-40 shrink-0 snap-start overflow-hidden rounded-xl text-left outline-offset-2 transition-opacity",
              v.slug === vehicle.slug ? "ring-2 ring-brand-light" : "opacity-70 hover:opacity-100",
            )}
          >
            <span className="block aspect-[16/10] overflow-hidden"><Photo photo={VEHICLE_PHOTOS[v.slug]} sizes="10rem" /></span>
            <span className="block truncate bg-ink-2 px-3 py-2 text-sm font-medium">{v.name}</span>
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">Photos show representative vehicles. Your car will be the class you book or similar.</p>
    </div>
  );
}
