import type { Metadata } from "next";
import Link from "next/link";
import PixelStudio from "../pixel-studio";

export const metadata: Metadata = {
  title: "Pixel Studio Pro | PIXBIT WORLDS",
  description: "Create, save, and export pixel art with the PIXBIT WORLDS browser studio.",
};

export default function StudioPage() {
  return (
    <main id="main" className="shell pro-page">
      <div className="studio-page-heading">
        <div><Link className="eyebrow" href="/">PIXBIT WORLDS</Link><h1>Pixel Studio <span className="accent">Pro</span></h1></div>
        <p>Draw, import, and export pixel art. Drafts save on this device, one per canvas size.</p>
      </div>
      <PixelStudio pro />
    </main>
  );
}
