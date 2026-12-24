import type { Metadata } from "next";
import { FaqExplorer } from "@/components/faq/FaqExplorer";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about flight delays, flat rates, cancellations and child seats.",
};

export default function FaqPage() {
  return (
    <div className="container-lux py-10">
      <PageIntro title="Questions, answered" text="Search, or browse by topic." />
      <FaqExplorer />
    </div>
  );
}
