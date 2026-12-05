"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { officialLogo } from "./brand";
import { Icon } from "./icons";

const sections = [
  ["Worlds", "worlds"], ["About", "about"], ["Roadmap", "roadmap"], ["Community", "community"],
];

export function SiteHeader() {
  const pathname = usePathname();
  const home = pathname === "/";
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => { if (menu.current) menu.current.open = false; };
  const links = sections.map(([label, id]) => <Link key={id} href={home ? "#" + id : "/#" + id}
    onClick={close}>{label}</Link>);
  const market = <Link href="/market" onClick={close} aria-current={pathname === "/market" ? "page" : undefined}>Market</Link>;

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="brand" href={home ? "#top" : "/"} onClick={close}>
          <Image src={officialLogo} alt="" width={60} height={60} unoptimized />
          <span>PIXBIT<span className="accent"> WORLDS</span></span>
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
