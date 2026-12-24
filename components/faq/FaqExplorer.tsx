"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { BRAND, CHILD_SEAT_FEE, FREE_CANCELLATION_HOURS, MEET_AND_GREET_FEE } from "@/lib/config";
import { TabBar } from "../motion/TabBar";

type Topic = "all" | "flights" | "pricing" | "booking";

const FAQS: { topic: Exclude<Topic, "all">; q: string; a: string }[] = [
  { topic: "flights", q: "What happens if my flight is delayed?", a: "We track every inbound flight. If your arrival moves by more than 10 minutes, your pickup time is adjusted automatically and your chauffeur is notified. There is no charge for airline delays." },
  { topic: "flights", q: "What is Meet & Greet?", a: `For $${MEET_AND_GREET_FEE}, your chauffeur waits inside the terminal at baggage claim with a name sign, helps with your luggage and walks you to the car.` },
  { topic: "pricing", q: "Are your airport prices really flat?", a: "Yes. Trips between our listed areas and DCA, IAD, BWI or Union Station are a fixed price per vehicle, in either direction, with no surge pricing. Addresses outside those areas are priced by distance at a published per-mile rate." },
  { topic: "pricing", q: "How does hourly service work?", a: "Book a chauffeur and vehicle by the hour for meetings, events or a night out. Most vehicles have a 3-hour minimum, and each hour includes up to 25 miles." },
  { topic: "booking", q: "What is your cancellation policy?", a: `Cancel at least ${FREE_CANCELLATION_HOURS} hours before pickup for a full refund. If your airline cancels your flight, you get a 100% refund or free rebooking, whenever it happens. You can cancel online from Manage booking.` },
  { topic: "booking", q: "Do you provide child safety seats?", a: `Yes. Infant, convertible and booster seats are available for $${CHILD_SEAT_FEE} per seat. Add them when you book so we can install them before pickup.` },
];

export function FaqExplorer() {
  const [topic, setTopic] = useState<Topic>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(FAQS[0].q);
  const needle = query.trim().toLowerCase();
  const list = FAQS.filter((f) => (topic === "all" || f.topic === topic) && (!needle || `${f.q} ${f.a}`.toLowerCase().includes(needle)));

  return (
    <div className="max-w-4xl">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
        <input type="search" aria-label="Search questions" placeholder="Search, for example “child seat”" value={query} onChange={(e) => setQuery(e.target.value)} className="input-lux !py-4 !pl-12 !text-base" />
      </div>
      <TabBar
        label="Topic"
        panelId="faq-panel"
        className="mt-4"
        items={[
          { id: "all", label: "All" },
          { id: "flights", label: "Flights" },
          { id: "pricing", label: "Pricing" },
          { id: "booking", label: "Booking" },
        ]}
        value={topic}
        onChange={setTopic}
      />
      <div id="faq-panel" role="tabpanel" className="mt-4 border-t border-line">
        <AnimatePresence initial={false} mode="popLayout">
          {list.map((item) => {
            const isOpen = open === item.q;
            const id = `faq-${FAQS.indexOf(item)}`;
            return (
              <motion.div key={item.q} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="border-b border-line">
                <h2>
                  <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(isOpen ? null : item.q)} className="flex w-full items-center justify-between gap-4 py-5 text-left text-lg font-medium">
                    {item.q}
                    <motion.span animate={{ rotate: isOpen ? 45 : 0 }} className="shrink-0 text-brand-light"><Plus className="h-5 w-5" aria-hidden /></motion.span>
                  </button>
                </h2>
                <motion.div id={id} initial={false} animate={{ height: isOpen ? "auto" : 0 }} transition={{ duration: 0.28, ease: "easeOut" }} className="overflow-hidden" inert={!isOpen}>
                  <p className="max-w-2xl pb-6 leading-relaxed text-ivory-dim">{item.a}</p>
                </motion.div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {list.length === 0 && (
          <p className="py-10 text-ivory-dim">
            No question matches that. Try another word, or call{" "}
            <a className="font-semibold text-brand-light hover:underline" href={`tel:${BRAND.phone.replace(/[^+\d]/g, "")}`}>{BRAND.phone}</a>.
          </p>
        )}
      </div>
    </div>
  );
}
