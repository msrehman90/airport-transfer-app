import { LIVE_DATA } from "@/lib/client/api";
import { publicEnv } from "@/lib/env";

/** Shown until launch (NEXT_PUBLIC_PREVIEW), and whenever bookings are only saved in the browser. */
export function DemoBanner() {
  if (LIVE_DATA && !publicEnv.preview) return null;
  return (
    <p className="border-b border-brand/20 bg-brand/[0.07] px-5 py-2 text-center text-sm text-ivory">
      <strong>We haven&apos;t opened yet.</strong> This is a preview, so no car will be sent.
    </p>
  );
}
