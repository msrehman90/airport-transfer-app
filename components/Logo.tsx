import { BRAND } from "@/lib/config";

/** Logo colours taken from the brand artwork. */
export const LOGO_INK = "#142d29";
export const LOGO_SAGE = "#edf2e9";

type LogoSize = "sm" | "md" | "lg";

const SIZES: Record<LogoSize, { word: string; sub: string; gap: string }> = {
  sm: { word: "text-[26px]", sub: "text-[8px] tracking-[0.42em]", gap: "mt-0.5" },
  md: { word: "text-[34px]", sub: "text-[9px] tracking-[0.45em]", gap: "mt-1" },
  lg: { word: "text-[64px]", sub: "text-[13px] tracking-[0.5em]", gap: "mt-2" },
};

/**
 * "zuzu EXPRESS" wordmark: heavy lowercase grotesque with a letter-spaced
 * sub-line, matching the brand artwork. Rendered as text so it stays crisp.
 */
export function Logo({ size = "sm", className = "" }: { size?: LogoSize; className?: string }) {
  const s = SIZES[size];
  return (
    <span
      className={`inline-flex flex-col items-center leading-none ${className}`}
      style={{ color: LOGO_INK }}
      role="img"
      aria-label={BRAND.name}
    >
      <span
        aria-hidden
        className={`${s.word} font-extrabold lowercase`}
        style={{ fontFamily: '"Inter", "Helvetica Neue", Arial, sans-serif', letterSpacing: "-0.035em" }}
      >
        {BRAND.wordmark}
      </span>
      <span aria-hidden className={`${s.gap} ${s.sub} font-medium uppercase`} style={{ paddingLeft: "0.45em" }}>
        {BRAND.wordmarkSub}
      </span>
    </span>
  );
}
