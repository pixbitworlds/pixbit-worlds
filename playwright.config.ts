import { defineConfig } from "@playwright/test";

const externalServer = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = externalServer || "http://127.0.0.1:3107";

export default defineConfig({
  testDir: "./tests",
  outputDir: ".local-tools/playwright-results",
  workers: 2,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 1280, height: 720 },
    reducedMotion: "reduce",
  },
  webServer: externalServer ? undefined : {
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3107",
    url: baseURL,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
