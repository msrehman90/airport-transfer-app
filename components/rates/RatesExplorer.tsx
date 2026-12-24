"use client";

import { useEffect, useMemo, useState } from "react";
import { AIRPORTS, CITY_ZONES, VEHICLE_CATEGORIES, VEHICLE_CLASSES, type AirportCode, type VehicleSlug } from "@/lib/config";
import { fetchCatalog, type Catalog } from "@/lib/client/api";
import { demoCatalog, subscribeDemoDB } from "@/lib/client/demo-store";
import { AnimatedFare } from "../motion/AnimatedFare";
import { TabBar } from "../motion/TabBar";
import { RouteMap } from "../RouteMap";
import { ButtonLink, Field, Spinner, cn } from "../ui";

/** Airport tabs, a map and a scrollable fare list that all show the same route. */
export function RatesExplorer({ initialVehicle }: { initialVehicle: VehicleSlug }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [airport, setAirport] = useState<AirportCode>("DCA");
  const [zone, setZone] = useState("reston");
  const [vehicle, setVehicle] = useState<VehicleSlug>(initialVehicle);

  useEffect(() => {
    let active = true;
    const load = () =>
      fetchCatalog()
        .then((c) => active && setCatalog(c))
        .catch((e: Error) => {
          if (!active) return;
          setError(e.message);
          setCatalog(demoCatalog());
        });
    load();
    const unsubscribe = subscribeDemoDB(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const fares = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of catalog?.flatRates ?? []) {
      if (r.airportCode === airport && r.vehicleSlug === vehicle) map.set(r.cityZone, r.oneWayFare);
    }
    return map;
  }, [catalog, airport, vehicle]);

  const selectedZone = CITY_ZONES.find((z) => z.slug === zone) ?? CITY_ZONES[0];
  const selectedFare = fares.get(selectedZone.slug);
  const airportName = AIRPORTS.find((a) => a.code === airport)?.shortName ?? airport;

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <TabBar
          label="Airport or station"
          panelId="rates-panel"
          items={AIRPORTS.map((a) => ({ id: a.code, label: a.shortName }))}
          value={airport}
          onChange={setAirport}
        />
        <Field label="Vehicle" htmlFor="rates-vehicle" className="lg:w-72">
          <select id="rates-vehicle" className="input-lux" value={vehicle} onChange={(e) => setVehicle(e.target.value as VehicleSlug)}>
            {VEHICLE_CATEGORIES.map((c) => (
              <optgroup key={c.id} label={c.label}>
                {VEHICLE_CLASSES.filter((v) => v.category === c.id).map((v) => (
                  <option key={v.slug} value={v.slug}>{v.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
      </div>

      {error && <p className="mt-3 text-sm text-warning">Showing standard rates ({error}).</p>}

      <div id="rates-panel" role="tabpanel" className="mt-5 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <RouteMap airport={airport} zone={zone} onAirport={setAirport} onZone={setZone} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div aria-live="polite">
              <p className="text-ivory-dim">{selectedZone.name} to {airportName}</p>
              {selectedFare != null ? (
                <AnimatedFare value={selectedFare} className="font-serif text-5xl" />
              ) : (
                <p className="font-serif text-3xl">{catalog ? "Priced by distance" : "Loading fare"}</p>
              )}
            </div>
            <ButtonLink href={`/book?service=to_airport&airport=${airport}&zone=${selectedZone.slug}&vehicle=${vehicle}`} size="lg">
              Book this ride
            </ButtonLink>
          </div>
        </div>

        <div className="relative">
          {!catalog ? (
            <div className="flex justify-center p-10"><Spinner /></div>
          ) : (
            <ul className="scroll-panel max-h-[34rem] divide-y divide-line overflow-y-auto overscroll-contain rounded-2xl border border-line" tabIndex={0} aria-label={`One-way fares to ${airportName}`}>
              {CITY_ZONES.map((z) => {
                const fare = fares.get(z.slug);
                const active = z.slug === zone;
                return (
                  <li key={z.slug}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setZone(z.slug)}
                      className={cn(
                        "flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors",
                        active ? "bg-brand text-white" : "hover:bg-ink-2",
                      )}
                    >
                      <span>{z.name}<span className={cn("ml-2 text-sm", active ? "text-white/70" : "text-muted")}>{z.state}</span></span>
                      {fare != null ? <AnimatedFare value={fare} className="text-lg font-semibold" /> : <span className="text-sm">By distance</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      <p className="mt-6 max-w-3xl text-sm text-muted">
        Fares are one way and the same in either direction. Round trips are double. Addresses outside these areas are priced by
        distance. Meet &amp; Greet adds $25 and each child seat adds $15.
      </p>
    </div>
  );
}
