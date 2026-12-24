"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { Phone } from "lucide-react";
import { BRAND } from "@/lib/config";
import { Logo } from "./Logo";
import { ButtonLink, cn } from "./ui";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/fleet", label: "Fleet" },
  { href: "/rates", label: "Rates" },
  { href: "/services", label: "Services" },
  { href: "/faq", label: "FAQ" },
  { href: "/track", label: "Manage booking" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const isApp = pathname.startsWith("/admin") || pathname.startsWith("/driver");
  const mobileNav = useRef<HTMLElement>(null);

  // On phones the tabs scroll sideways; keep the current one in view.
  useEffect(() => {
    const nav = mobileNav.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && current) nav.scrollTo({ left: current.offsetLeft - nav.clientWidth / 2 + current.clientWidth / 2, behavior: "smooth" });
  }, [pathname]);

  const links = (group: string) =>
    NAV.map((item) => {
      const active = isActive(pathname, item.href);
      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex h-full shrink-0 items-center whitespace-nowrap px-3.5 text-sm transition-colors",
            active ? "font-semibold text-ivory" : "text-ivory-dim hover:text-ivory",
          )}
        >
          {item.label}
          {active && (
            <motion.span
              layoutId={`nav-${group}`}
              className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-brand-light"
              transition={{ type: "spring", stiffness: 420, damping: 36 }}
            />
          )}
        </Link>
      );
    });

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/95 backdrop-blur-md">
      <div className="container-lux flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3" aria-label="Home">
          <Logo size="sm" />
        </Link>

        {!isApp && (
          <nav className="hidden h-full items-center lg:flex" aria-label="Main">
            {links("desktop")}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <a
            href={`tel:${BRAND.phone.replace(/[^+\d]/g, "")}`}
            aria-label={`Call ${BRAND.phone}`}
            className="flex items-center gap-2 rounded-full px-3 py-2 text-sm text-ivory-dim hover:text-brand"
          >
            <Phone className="h-4 w-4" /> <span className="hidden md:inline">{BRAND.phone}</span>
          </a>
          {!isApp && (
            <ButtonLink href="/book" size="sm">
              Book a ride
            </ButtonLink>
          )}
        </div>
      </div>

      {!isApp && (
        <nav ref={mobileNav} className="no-scrollbar relative flex h-11 overflow-x-auto border-t border-line/70 px-2 lg:hidden" aria-label="Main">
          {links("mobile")}
        </nav>
      )}
    </header>
  );
}
