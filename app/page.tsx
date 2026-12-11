import Image from "next/image";
import Link from "next/link";
import { officialLogo } from "./brand";
import { Icon, type IconName } from "./icons";
import PixelStudio from "./pixel-studio";

const contacts: { label: string; href: string; icon: IconName }[] = [
  { label: "Follow on X", href: "https://x.com/pixbitio", icon: "x" },
  { label: "Join Telegram", href: "https://t.me/pixbitio", icon: "telegram" },
  { label: "Email us", href: "mailto:pixbitworlds@gmail.com", icon: "mail" },
];

const worlds = [
  { name: "Genesis World", key: "genesis", description: "An amber-lit futuristic city on the edge of the first frontier." },
  { name: "Ember Reach", key: "ember", description: "Molten rivers cut through a volcanic landscape beneath an ash-filled sky." },
  { name: "Null Basin", key: "null", description: "A small research station looks out over an icy basin and its distant moon." },
];

const features: { title: string; details: string; icon: IconName; planned?: boolean }[] = [
  { title: "Pixel Studio Pro", details: "Draw on up to 128 × 128 pixels with a custom palette, brushes, and full-screen workspace.", icon: "grid" },
  { title: "Local drafts & PNG", details: "Keep a draft for each canvas size in your browser. Import and export PNG artwork.", icon: "save" },
  { title: "Profiles & gallery", details: "Publish pixel art and browse work by other creators.", icon: "people", planned: true },
  { title: "Collaborative worlds", details: "Build shared pixel canvases with the community.", icon: "worlds", planned: true },
];

const phases = [
  ["Foundation", "Available", "The PIXBIT site and first world concepts."],
  ["Pixel Studio Pro", "Available", "A dedicated editor with local drafts, precision tools, and PNG workflows."],
  ["Profiles & Gallery", "Planned", "Creator profiles and a public gallery for community artwork."],
  ["Collaborative Worlds", "Planned", "Shared canvases and tools for building worlds together."],
  ["Domain migration", "Planned", "Move to pixbit.io after domain registration and migration approval."],
  ["Solana Ecosystem", "Planned", "Future integration on Solana, including the planned PIXBIT token."],
];

export default function Home() {
  return (
    <>
      <main id="main">
        <section className="hero">
          <div className="shell hero-layout">
            <div className="hero-copy">
              <p className="eyebrow"><i /> COMMUNITY-DRIVEN PIXEL ART</p>
              <h1><span>WE BUILD</span> <span>WORLDS,</span> <span className="accent">ONE PIXEL</span> <span className="accent">AT A TIME.</span></h1>
              <p className="hero-description">Create pixel art in your browser and explore the worlds taking shape around it.</p>
              <div className="actions">
                <Link className="button primary" href="/studio"><Icon name="pencil" /> Start creating</Link>
                <a className="button" href="#worlds">Explore worlds</a>
              </div>
            </div>
            <figure className="hero-art">
              <div className="hero-image">
                <Image src="/worlds/genesis-v02.png" alt="Amber sunset above a futuristic pixel-art city and its illuminated skyline" fill preload unoptimized />
                <span className="spark spark-one" aria-hidden="true" />
                <span className="spark spark-two" aria-hidden="true" />
                <span className="spark spark-three" aria-hidden="true" />
              </div>
              <figcaption><span><i /> GENESIS WORLD</span><span>CONCEPT ART</span></figcaption>
            </figure>
          </div>
        </section>

        <section className="shell section" id="studio" aria-labelledby="studio-title">
          <div className="section-heading studio-preview-heading">
            <div><p className="eyebrow">CREATE</p><h2 id="studio-title">Pixel Studio</h2></div>
            <Link className="button primary" href="/studio"><Icon name="grid" /> Open Studio Pro</Link>
          </div>
          <PixelStudio />
        </section>

        <section className="section band" id="worlds" aria-labelledby="worlds-title">
          <div className="shell">
            <div className="section-heading"><h2 id="worlds-title">Explore worlds</h2><p>Explore three environments imagined for the PIXBIT universe.</p></div>
            <div className="cards">{worlds.map(({ name, key, description }) => (
              <article className="world" key={key}>
                <Image src={`/worlds/${key}-v02.png`} width={384} height={224} alt="" unoptimized />
                <div><p className="eyebrow">Concept</p><h3>{name}</h3><p>{description}</p></div>
              </article>
            ))}</div>
            <p className="market-entry"><Link className="button" href="/market" prefetch={false}>Explore Market World</Link></p>
          </div>
        </section>

        <section className="section" id="about" aria-labelledby="about-title">
          <div className="shell about-layout">
            <div><p className="eyebrow">ABOUT PIXBIT</p><h2 id="about-title">Small pixels.<br />Shared worlds.</h2></div>
            <p>PIXBIT is a digital pixel universe shaped by its creators. Start with a local drawing today. In future releases, publish your work and build larger worlds with other pixel artists.</p>
          </div>
        </section>

        <section className="section band" id="features" aria-labelledby="features-title">
          <div className="shell">
            <h2 id="features-title">Platform features</h2>
            <div className="cards feature-grid">{features.map(({ title, details, icon, planned }) =>
              <article key={title}>
                <div className="feature-meta"><Icon name={icon} /><small className={planned ? "planned" : ""}>{planned ? "Planned" : "Available"}</small></div>
                <h3>{title}</h3><p>{details}</p>
              </article>)}
            </div>
          </div>
        </section>

        <section className="shell section" id="roadmap" aria-labelledby="roadmap-title">
          <h2 id="roadmap-title">Roadmap</h2>
          <ol className="roadmap">
            {phases.map(([title, status, copy], index) => (
              <li key={title}><span className="phase-number">0{index + 1}</span><div><h3>{title}</h3><p>{copy}</p></div>
                <small className={status === "Planned" ? "planned" : ""}>{status}</small>
              </li>
            ))}
          </ol>
        </section>

        <section className="section community" id="community" aria-labelledby="community-title">
          <div className="shell about-layout">
            <div><p className="eyebrow">COMMUNITY</p><h2 id="community-title">Build with us.</h2></div>
            <div><p>Follow development, share your pixel art, or get in touch.</p>
              <div className="actions">{contacts.map(({ label, href, icon }) => <a className="button" key={href} href={href}><Icon name={icon} />{label}</a>)}</div>
            </div>
          </div>
        </section>
      </main>

      <footer className="shell site-footer">
        <a className="brand" href="#top">
          <Image src={officialLogo} alt="" width={60} height={60} unoptimized />
          <span>PIXBIT</span>
        </a>
        <nav aria-label="Footer navigation"><a href="#worlds">Worlds</a><Link href="/studio">Studio</Link><a href="#community">Contact</a></nav>
        <a href="#top">Back to top</a>
      </footer>
    </>
  );
}
