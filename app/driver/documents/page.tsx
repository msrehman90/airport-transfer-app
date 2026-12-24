import type { Metadata } from "next";
import { DriverDocumentsPage } from "@/components/driver/DriverDocuments";

export const metadata: Metadata = {
  title: "Your documents",
  robots: { index: false, follow: false },
};

export default function DocumentsPage() {
  return <DriverDocumentsPage />;
}
