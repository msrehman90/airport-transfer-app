"use client";

import { useState } from "react";
import { BRAND } from "@/lib/config";
import type { ServiceType } from "@/lib/pricing";
import { RouteMap } from "../RouteMap";
import { QuoteWidget } from "./QuoteWidget";

/** Home hero: the quote form and the map share one route, so changing either updates both. */
export function HomeHero() {
  const [airport, setAirport] = useState("DCA");
  const [zone, setZone] = useState("reston");
  const [service, setService] = useState<ServiceType>("to_airport");

  function chooseOnMap(apply: () => void) {
    if (service !== "to_airport" && service !== "from_airport") setService("to_airport");
    apply();
  }

  return (
    <section className="container-lux grid items-start gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12 lg:py-12">
      <div>
        <h1 className="heading-lux text-5xl leading-[1.02] sm:text-6xl">Your flight has a car waiting.</h1>
        <p className="mt-4 max-w-lg text-lg text-ivory-dim">
          Flat-rate chauffeurs for every DC-area airport. Tap the map or use the form, and the fare updates as you go.
        </p>
        <div className="mt-6">
          <QuoteWidget
            airport={airport}
            zone={zone}
            service={service}
            onAirport={setAirport}
            onZone={setZone}
            onService={setService}
          />
        </div>
      </div>
      <div>
        <RouteMap
          airport={airport}
          zone={zone}
          reverse={service === "from_airport"}
          onAirport={(code) => chooseOnMap(() => setAirport(code))}
          onZone={(slug) => chooseOnMap(() => setZone(slug))}
        />
        <p className="mt-3 text-sm text-muted">
          {BRAND.name} covers Washington DC, Northern Virginia and Maryland. The map is a sketch, not the exact route.
        </p>
      </div>
    </section>
  );
}
