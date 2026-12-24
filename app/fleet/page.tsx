import type { Metadata } from "next";
import { FleetShowcase } from "@/components/fleet/FleetShowcase";
import { PageIntro } from "@/components/PageIntro";
import { getVehicleSeed } from "@/lib/config";

export const metadata: Metadata = {
  title: "Fleet",
  description: "Sedans, SUVs, limousines and group vehicles with a professional chauffeur.",
};

export default async function FleetPage({ searchParams }: { searchParams: Promise<{ vehicle?: string | string[] }> }) {
  const { vehicle } = await searchParams;
  const initial = getVehicleSeed(typeof vehicle === "string" ? vehicle : null)?.slug ?? "sedan";
  return (
    <div className="container-lux py-10">
      <PageIntro title="Choose your car" text="Swipe, use the arrows, or pick from the row below." />
      <FleetShowcase key={initial} initial={initial} />
    </div>
  );
}
