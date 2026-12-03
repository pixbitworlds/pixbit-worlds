import Image from "next/image";
import { officialLogo } from "./brand";
import PixelStudio from "./pixel-studio";

const navigation = [
  ["Worlds", "#worlds"], ["Studio", "#studio"], ["About", "#about"],
  ["Roadmap", "#roadmap"], ["Community", "#community"],
];
const contacts = [
  ["Follow on X", "https://x.com/pixbitworlds"],
  ["Join Telegram", "https://t.me/pixbitworlds"],
  ["Email us", "mailto:pixbitworlds@gmail.com"],
];
const worlds = [
  ["Genesis World", "genesis", "An amber sun rises over the first outpost.", "Concept"],
  ["Ember Reach", "ember", "Red ridges and signal towers on a volcanic horizon.", "Concept"],
  ["Null Basin", "null", "An ice-blue frontier under a distant moon.", "Concept"],
];

export default function Home() {
  const brand = (
    <>
      <Image src={officialLogo} alt="" width={36} height={36} unoptimized />
      <span>PIXBIT<span className="accent"> WORLDS</span></span>
    </>
  );

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header" id="top">
        <div className="shell header-inner">
          <a className="brand" href="#top">{brand}</a>
          <nav aria-label="Main navigation">
            {navigation.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
          </nav>
          <a className="button header-action" href="#studio">Open Studio <span aria-hidden="true">▦</span></a>
        </div>
      </header>

      <main id="main">
        <section className="hero">
          <div className="shell hero-layout">
            <div className="hero-copy">
              <p className="eyebrow"><i /> A COMMUNITY-DRIVEN PIXEL UNIVERSE</p>
              <h1>WE BUILD<br />WORLDS,<br /><span className="accent">ONE PIXEL<br />AT A TIME.</span></h1>
              <p className="hero-description">Explore imagined worlds and make pixel art of your own. It starts with a single square.</p>
              <div className="actions">
                <a className="button primary" href="#studio">Start creating</a>
                <a className="button" href="#worlds">Explore worlds</a>
              </div>
            </div>
            <figure className="hero-art">
              <div className="hero-image">
                <Image src="/worlds/genesis.png" alt="Pixel art of an amber sunrise over rocky ground and a signal outpost" fill preload unoptimized />
              </div>
              <figcaption><span><i /> GENESIS WORLD</span><span>CONCEPT ART</span></figcaption>
            </figure>
          </div>
        </section>

        <section className="shell section" id="studio" aria-labelledby="studio-title">
          <p className="eyebrow">CREATE</p>
          <div className="section-heading">
            <h2 id="studio-title">Pixel Studio</h2>
            <p>Sketch a sprite or start a landscape. Your canvas saves in this browser and exports as a PNG.</p>
          </div>
          <PixelStudio />
        </section>

        <section className="section band" id="about" aria-labelledby="about-title">
          <div className="shell about-layout">
            <div><p className="eyebrow">ABOUT PIXBIT WORLDS</p><h2 id="about-title">Small pixels.<br />Shared worlds.</h2></div>
            <p>PIXBIT WORLDS is a community-driven digital pixel universe. The first step is a local studio for making art. Shared worlds and community publishing are planned next.</p>
          </div>
        </section>

        <section className="shell section" id="features" aria-labelledby="features-title">
          <p className="eyebrow">PLATFORM</p><h2 id="features-title">Platform features</h2>
          <div className="cards feature-grid">
            <article><span aria-hidden="true">▦</span><h3>Pixel editor</h3><p>Draw on 16, 32, or 64-pixel square canvases with a pencil, eraser, and fill tool.</p></article>
            <article><span aria-hidden="true">▣</span><h3>Local drafts</h3><p>Return to the last drawing on this browser. Each canvas size keeps its own draft.</p></article>
            <article><span aria-hidden="true">▤</span><h3>PNG export</h3><p>Download your artwork at its native resolution with transparency preserved.</p></article>
          </div>
        </section>

        <section className="section band" id="worlds" aria-labelledby="worlds-title">
          <div className="shell">
            <p className="eyebrow">WORLD CONCEPTS</p>
            <div className="section-heading"><h2 id="worlds-title">Explore worlds</h2><p>Three concept studies for the PIXBIT universe.</p></div>
            <div className="cards">{worlds.map(([name, key, description, status]) => (
              <article className="world" key={key}>
                <Image src={`/worlds/${key}.png`} width={320} height={208} alt="" unoptimized />
                <div><p className="eyebrow">{status}</p><h3>{name}</h3><p>{description}</p></div>
              </article>
            ))}</div>
          </div>
        </section>

        <section className="shell section" id="roadmap" aria-labelledby="roadmap-title">
          <p className="eyebrow">DEVELOPMENT</p><h2 id="roadmap-title">Roadmap</h2>
          <dl className="roadmap">
            <div><dt>Available locally</dt><dd><h3>Frontend & Pixel Studio</h3><p>World concepts, a browser-based editor, local drafts, and PNG export.</p></dd></div>
            <div><dt>Planned</dt><dd><h3>Community worlds</h3><p>Shared canvases, creator profiles, and community publishing.</p></dd></div>
            <div><dt>Future plans</dt><dd><h3>Solana ecosystem</h3><p>Future integration and the planned PIXBIT token will use Solana. PIXBIT WORLDS will have no blockchain of its own.</p></dd></div>
          </dl>
        </section>

        <section className="section community" id="community" aria-labelledby="community-title">
          <div className="shell about-layout">
            <div><p className="eyebrow">COMMUNITY</p><h2 id="community-title">Build with us.</h2></div>
            <div><p>Follow development, share your pixel art, or get in touch.</p>
              <div className="actions">{contacts.map(([label, href]) => <a className="button" key={href} href={href}>{label}</a>)}</div>
            </div>
          </div>
        </section>
      </main>

      <footer className="shell site-footer">
        <a className="brand" href="#top">{brand}</a>
        <a href="#top">Back to top</a>
      </footer>
    </>
  );
}
