import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PIXBIT",
    short_name: "PIXBIT",
    description: "WE BUILD WORLDS, ONE PIXEL AT A TIME.",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/logo/pixbit-192.png", sizes: "192x192", type: "image/png" },
      { src: "/logo/pixbit-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
