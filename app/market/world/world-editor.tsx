"use client";

import { useState } from "react";
import PixelStudio from "../../pixel-studio";
import { worldTemplate } from "./world-template";

export function WorldEditor({ mint, volume, liquidity }: {
  mint: string; volume: number | null; liquidity: number | null;
}) {
  const [draft] = useState(() => ({ mint, pixels: worldTemplate(mint, volume, liquidity) }));
  return <PixelStudio pro world={draft} />;
}
