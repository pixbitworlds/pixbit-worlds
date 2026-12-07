"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { officialLogo } from "./brand";
import { Icon } from "./icons";

const sections = [
  ["Worlds", "worlds"], ["About", "about"], ["Roadmap", "roadmap"], ["Community", "community"],
];

export function SiteHeader() {
  const pathname = usePathname();
  const home = pathname === "/";
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => { if (menu.current) menu.current.open = false; };
  useEffect(() => {
    const element = header.current;
    const disclosure = menu.current;
    if (!element || pathname !== "/market") return;
    const mobile = matchMedia("(max-width: 820px) and (pointer: coarse)");
    let last = Math.max(0, scrollY), distance = 0, frame = 0;
    const reveal = () => {
      element.removeAttribute("data-market-header-hidden");
      last = Math.max(0, scrollY);
      distance = 0;
    };
    const update = () => {
      frame = 0;
      const y = Math.max(0, scrollY);
      if (!mobile.matches || y <= 8 || disclosure?.open || element.querySelector(":focus-visible")) {
        reveal();
        return;
      }
      const delta = y - last;
      last = y;
      if (!delta) return;
      distance = distance * delta > 0 ? distance + delta : delta;
      if (distance <= -14 || (distance >= 20 && y > 72)) {
        element.toggleAttribute("data-market-header-hidden", distance > 0);
        distance = 0;
      }
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    element.addEventListener("focusin", scroll);
    disclosure?.addEventListener("toggle", reveal);
    mobile.addEventListener("change", reveal);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      reveal();
      element.removeEventListener("focusin", scroll);
      disclosure?.removeEventListener("toggle", reveal);
      mobile.removeEventListener("change", reveal);
      window.removeEventListener("scroll", scroll);
    };
  }, [pathname]);
  const links = sections.map(([label, id]) => <Link key={id} href={home ? "#" + id : "/#" + id}
    onClick={close}><span className="pixel-nav-icon"><Icon name={id === "worlds" ? "worlds" : id === "community" ? "people" : "grid"} /></span>{label}</Link>);
  const market = <Link href="/market" onClick={close} aria-current={pathname === "/market" ? "page" : undefined}>
    <span className="pixel-nav-icon"><Icon name="grid" /></span>Market
  </Link>;

  return (
    <header ref={header} className="site-header">
      <div className="shell header-inner">
        <Link className="brand notranslate" translate="no" href={home ? "#top" : "/"} onClick={close}>
          <Image src={officialLogo} alt="" width={60} height={60} unoptimized />
          <span>PIXBIT<span className="accent"> WORLDS</span><small className="pixel-market-tagline" aria-hidden="true">WE BUILD WORLDS, ONE PIXEL AT A TIME.</small></span>
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">{links}{market}</nav>
        <Link className="button primary header-action" href="/studio" onClick={close} aria-current={pathname === "/studio" ? "page" : undefined}>
          <Icon name="grid" /> <span>Open Studio</span>
        </Link>
        <details ref={menu} className="mobile-menu" onKeyDown={(event) => {
          if (event.key === "Escape") { close(); menu.current?.querySelector("summary")?.focus(); }
        }}>
          <summary><Icon name="menu" /><span>Menu</span></summary>
          <nav aria-label="Mobile navigation">{links}{market}<Link href="/studio" onClick={close}>Pixel Studio Pro</Link></nav>
        </details>
      </div>
    </header>
  );
}
