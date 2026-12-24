"use client";

import { motion, useReducedMotion } from "framer-motion";
import { AIRPORTS, CITY_ZONES, type AirportCode } from "@/lib/config";
import { cn } from "./ui";

const WIDTH = 820;
const HEIGHT = 640;
const WEST = -77.55;
const NORTH = 39.31;
const SCALE_X = 735;
const SCALE_Y = 945;

function project(lat: number, lng: number): [number, number] {
  return [(lng - WEST) * SCALE_X, (NORTH - lat) * SCALE_Y];
}

/** Smooth path through real coordinates. */
function smooth(points: [number, number][], closed = false): string {
  const p = points.map(([lat, lng]) => project(lat, lng));
  const at = (i: number) => (closed ? p[(i + p.length) % p.length] : p[Math.max(0, Math.min(p.length - 1, i))]);
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  const segments = closed ? p.length : p.length - 1;
  for (let i = 0; i < segments; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1.map((n) => n.toFixed(1)).join(",")} ${c2.map((n) => n.toFixed(1)).join(",")} ${p2.map((n) => n.toFixed(1)).join(",")}`;
  }
  return d;
}

const POTOMAC = smooth([
  [39.16, -77.52], [39.07, -77.42], [39.06, -77.32], [38.99, -77.24], [38.96, -77.14], [38.91, -77.09],
  [38.89, -77.055], [38.86, -77.035], [38.8, -77.036], [38.73, -77.04], [38.66, -77.12], [38.6, -77.2],
]);

const BELTWAY = smooth(
  [
    [38.793, -77.04], [38.81, -76.93], [38.86, -76.87], [38.93, -76.86], [38.99, -76.89], [39.015, -76.97],
    [39.005, -77.1], [38.97, -77.18], [38.91, -77.22], [38.84, -77.22], [38.8, -77.16],
  ],
  true,
);

const SHORT_ZONE: Record<string, string> = {
  dc_downtown: "Downtown DC",
  arlington: "Arlington",
  alexandria: "Alexandria",
  tysons: "Tysons",
  reston: "Reston",
  fairfax: "Fairfax",
  manassas: "Manassas",
  bethesda: "Bethesda",
  silver_spring: "Silver Spring",
  rockville: "Rockville",
  columbia: "Columbia",
  annapolis: "Annapolis",
  baltimore: "Baltimore",
};

/** Where each area's label sits, so names stay clear of each other and of the airports. */
const LABEL_SIDE: Record<string, "left" | "above" | "below"> = {
  annapolis: "left",
  arlington: "left",
  bethesda: "left",
  baltimore: "left",
  columbia: "left",
  reston: "above",
  dc_downtown: "above",
  tysons: "below",
};

/** Areas packed around downtown: on phones their labels appear only when selected. */
const CROWDED = new Set(["arlington", "alexandria", "bethesda", "silver_spring", "tysons", "dc_downtown", "fairfax"]);

const AIRPORT_LABEL: Record<AirportCode, string> = { DCA: "DCA", IAD: "IAD", BWI: "BWI", UNION_DC: "Union Station" };

function routePath(from: [number, number], to: [number, number]): string {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const bend = 0.18;
  const cx = (from[0] + to[0]) / 2 + dy * bend;
  const cy = (from[1] + to[1]) / 2 - dx * bend;
  return `M${from[0].toFixed(1)},${from[1].toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${to[0].toFixed(1)},${to[1].toFixed(1)}`;
}

/**
 * Schematic map of the service area drawn from the real coordinates in lib/config.ts.
 * Areas and airports are selectable; a car drives the selected route.
 */
export function RouteMap({
  airport,
  zone,
  reverse = false,
  onAirport,
  onZone,
  className,
}: {
  airport: string;
  zone: string;
  /** True when the trip starts at the airport. */
  reverse?: boolean;
  onAirport?: (code: AirportCode) => void;
  onZone?: (slug: string) => void;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const a = AIRPORTS.find((x) => x.code === airport);
  const z = CITY_ZONES.find((x) => x.slug === zone);
  const start = z && project(z.lat, z.lng);
  const end = a && project(a.lat, a.lng);
  const path = start && end ? (reverse ? routePath(end, start) : routePath(start, end)) : null;
  const routeKey = `${airport}-${zone}-${reverse}`;

  return (
    <figure className={cn("relative", className)}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-auto w-full" role="group" aria-label="Map of our service area. Choose an area and an airport.">
        <rect width={WIDTH} height={HEIGHT} rx="28" fill="#0b1f3a" />
        <path d={POTOMAC} fill="none" stroke="#1d4668" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
        <path d={BELTWAY} fill="none" stroke="#35517a" strokeWidth="5" />
        <text x="268" y="488" fill="#8ea6c6" fontSize="15">I-495</text>
        <text x="120" y="215" fill="#8ea6c6" fontSize="15" transform="rotate(14 120 215)">Potomac River</text>

        {CITY_ZONES.map((c) => {
          const [x, y] = project(c.lat, c.lng);
          const selected = c.slug === zone;
          const side = LABEL_SIDE[c.slug];
          return (
            <g
              key={c.slug}
              role="button"
              tabIndex={0}
              aria-label={c.name}
              aria-pressed={selected}
              onClick={() => onZone?.(c.slug)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onZone?.(c.slug);
                }
              }}
              className="map-point cursor-pointer"
            >
              <circle cx={x} cy={y} r="20" fill="transparent" />
              <circle className="map-dot" cx={x} cy={y} r={selected ? 9 : 6} fill={selected ? "#ffffff" : "#8ea6c6"} />
              <text
                className={cn("map-label", CROWDED.has(c.slug) && !selected && "map-label-crowded")}
                x={x + (side === "left" ? -14 : side ? 0 : 14)}
                y={y + (side === "above" ? -15 : side === "below" ? 27 : 6)}
                textAnchor={side === "left" ? "end" : side ? "middle" : "start"}
                fontWeight={selected ? 700 : 500}
                fill={selected ? "#ffffff" : "#b9c9de"}
              >
                {SHORT_ZONE[c.slug] ?? c.name}
              </text>
            </g>
          );
        })}

        {path && (
          <g key={routeKey} pointerEvents="none">
            <motion.path
              d={path}
              fill="none"
              stroke="#34d399"
              strokeWidth="5"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, ease: "easeInOut" }}
            />
            {!reduce && (
              <g>
                <g transform="translate(-15 -8)">
                  <rect width="30" height="16" rx="6" fill="#ffffff" stroke="#0b1f3a" strokeWidth="2" />
                  <rect x="17" y="3" width="6" height="10" rx="2" fill="#0b1f3a" />
                  <rect x="5" y="3" width="4" height="10" rx="2" fill="#0b1f3a" />
                </g>
                <animateMotion dur="4.5s" repeatCount="indefinite" rotate="auto" path={path} calcMode="spline" keyTimes="0;0.8;1" keyPoints="0;1;1" keySplines="0.45 0 0.3 1;0 0 1 1" />
              </g>
            )}
          </g>
        )}

        {AIRPORTS.map((p) => {
          const [x, y] = project(p.lat, p.lng);
          const selected = p.code === airport;
          const label = AIRPORT_LABEL[p.code];
          const w = label.length * 11 + 24;
          const lx = p.code === "UNION_DC" ? x + 116 : p.code === "DCA" ? x + 66 : x;
          return (
            <g
              key={p.code}
              role="button"
              tabIndex={0}
              aria-label={p.name}
              aria-pressed={selected}
              onClick={() => onAirport?.(p.code)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onAirport?.(p.code);
                }
              }}
              className="map-point cursor-pointer"
            >
              {lx !== x && <line x1={x} y1={y} x2={lx - w / 2 + 6} y2={y} stroke={selected ? "#34d399" : "#8ea6c6"} strokeWidth="2" />}
              {lx !== x && <circle cx={x} cy={y} r="5" fill={selected ? "#34d399" : "#8ea6c6"} />}
              <rect
                className="map-dot"
                x={lx - w / 2}
                y={y - 19}
                width={w}
                height="38"
                rx="8"
                fill={selected ? "#34d399" : "#16325a"}
                stroke={selected ? "#34d399" : "#8ea6c6"}
                strokeWidth="1.5"
              />
              <text x={lx} y={y + 7} textAnchor="middle" fontSize="20" fontWeight="700" fill={selected ? "#06281c" : "#ffffff"}>
                {label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">Schematic map. Your chauffeur picks the best route on the day.</figcaption>
    </figure>
  );
}
