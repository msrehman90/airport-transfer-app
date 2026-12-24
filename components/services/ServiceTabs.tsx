"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { useState } from "react";
import { GALLERY_PHOTOS, HERO_PHOTO, VEHICLE_PHOTOS, type Photo as PhotoData } from "@/lib/config";
import type { ServiceType } from "@/lib/pricing";
import { TabBar } from "../motion/TabBar";
import { Photo } from "../Photo";
import { ButtonLink } from "../ui";

const SERVICES: { id: ServiceType; label: string; title: string; text: string; points: string[]; photo: PhotoData; action: string }[] = [
  {
    id: "to_airport",
    label: "To the airport",
    title: "Door to departures",
    text: "We collect you at home, the office or your hotel and take you to the curb at DCA, IAD, BWI or Union Station.",
    points: ["One flat rate from 13 listed areas", "Add a return trip in the same booking", "Free cancellation up to 24 hours before"],
    photo: HERO_PHOTO,
    action: "Book a ride to the airport",
  },
  {
    id: "from_airport",
    label: "From the airport",
    title: "Met when you land",
    text: "Give us your flight number. We watch the arrival time and move your pickup if the flight does.",
    points: ["No charge for airline delays", "Optional Meet & Greet at baggage claim for $25", "Full refund if the airline cancels your flight"],
    photo: VEHICLE_PHOTOS.suv,
    action: "Book an airport pickup",
  },
  {
    id: "hourly",
    label: "By the hour",
    title: "A car that waits for you",
    text: "Keep one car and one chauffeur for back-to-back meetings, a wedding or a night out.",
    points: ["Three-hour minimum for most vehicles", "25 miles included with each hour", "One chauffeur for the whole booking"],
    photo: GALLERY_PHOTOS[0],
    action: "Book by the hour",
  },
  {
    id: "point_to_point",
    label: "Point to point",
    title: "Any address to any address",
    text: "For everything that isn't an airport run. Enter both addresses and see the price before you book.",
    points: ["Priced by distance, shown up front", "No surge pricing at busy times", "One way or round trip"],
    photo: GALLERY_PHOTOS[2],
    action: "Book point to point",
  },
];

export function ServiceTabs() {
  const [id, setId] = useState<ServiceType>("to_airport");
  const service = SERVICES.find((s) => s.id === id) ?? SERVICES[0];
  return (
    <div>
      <TabBar label="Service" panelId="service-panel" items={SERVICES} value={id} onChange={setId} />
      <div id="service-panel" role="tabpanel" className="mt-5 grid overflow-hidden rounded-3xl bg-brand text-white lg:min-h-[27rem] lg:grid-cols-[1.2fr_1fr]">
        <div className="relative aspect-[16/10] overflow-hidden lg:aspect-auto">
          <AnimatePresence initial={false}>
            <motion.div
              key={service.id}
              className="absolute inset-0"
              initial={{ clipPath: "inset(0 0 0 100%)" }}
              animate={{ clipPath: "inset(0 0 0 0%)" }}
              exit={{ opacity: 0.99 }}
              transition={{ duration: 0.55, ease: [0.32, 0.72, 0, 1] }}
            >
              <Photo photo={service.photo} sizes="(min-width: 1024px) 55vw, 100vw" priority />
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex flex-col justify-center p-6 sm:p-10">
          <h2 className="font-serif text-4xl">{service.title}</h2>
          <p className="mt-4 text-white/80">{service.text}</p>
          <ul className="mt-6 space-y-3">
            {service.points.map((p) => (
              <li key={p} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden /> {p}</li>
            ))}
          </ul>
          <ButtonLink href={`/book?service=${service.id}`} size="lg" variant="outline" className="mt-8 self-start">{service.action}</ButtonLink>
        </div>
      </div>
    </div>
  );
}
