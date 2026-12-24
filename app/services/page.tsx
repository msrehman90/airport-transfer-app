import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import { DelayDemo } from "@/components/services/DelayDemo";
import { ServiceTabs } from "@/components/services/ServiceTabs";

export const metadata: Metadata = {
  title: "Services",
  description: "Airport drop-offs, flight-tracked pickups, hourly chauffeurs and point-to-point rides.",
};

export default function ServicesPage() {
  return (
    <div className="container-lux py-10">
      <PageIntro title="Four ways to ride" text="Airport runs, a car by the hour, or a single trip across town." />
      <ServiceTabs />
      <div className="py-16">
        <DelayDemo />
      </div>
    </div>
  );
}
