import type { Metadata } from "next";
import { DriverRidePage } from "@/components/driver/DriverClient";

export const metadata: Metadata = {
  title: "Your ride",
  robots: { index: false, follow: false },
};

/** The page holds no ride data: it asks the server, which checks the ride belongs to the signed-in driver. */
export default async function RidePage({ params }: { params: Promise<{ id: string }> }) {
  return <DriverRidePage id={(await params).id} />;
}
