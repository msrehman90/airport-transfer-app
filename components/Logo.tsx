import { BRAND } from "@/lib/config";

/** Logo colours taken from the brand artwork. */
export const LOGO_INK = "#142d29";
export const LOGO_SAGE = "#edf2e9";

type LogoSize = "sm" | "md" | "lg";

const SIZES: Record<LogoSize, string> = {
  sm: "text-[26px]",
  md: "text-[34px]",
  lg: "text-[64px]",
};

/** "ridezuzu" wordmark: heavy lowercase grotesque, rendered as text so it stays crisp. */
export function Logo({ size = "sm", className = "" }: { size?: LogoSize; className?: string }) {
  return (
    <span
      className={`inline-block font-extrabold lowercase leading-none ${SIZES[size]} ${className}`}
      style={{ color: LOGO_INK, fontFamily: '"Inter", "Helvetica Neue", Arial, sans-serif', letterSpacing: "-0.035em" }}
      role="img"
      aria-label={BRAND.name}
    >
      <span aria-hidden>{BRAND.wordmark}</span>
    </span>
  );
}
