import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import { RatesExplorer } from "@/components/rates/RatesExplorer";
import { getVehicleSeed } from "@/lib/config";

export const metadata: Metadata = {
  title: "Flat rates",
  description: "Flat-rate fares between the DC area and DCA, Dulles, BWI and Union Station.",
};

export default async function RatesPage({ searchParams }: { searchParams: Promise<{ vehicle?: string | string[] }> }) {
  const { vehicle } = await searchParams;
  const initial = getVehicleSeed(typeof vehicle === "string" ? vehicle : null)?.slug ?? "sedan";
  return (
    <div className="container-lux py-10">
      <PageIntro title="Flat rates to every airport" text="Pick an airport, then an area from the map or the list." />
      <RatesExplorer key={initial} initialVehicle={initial} />
    </div>
  );
}
