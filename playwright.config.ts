import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  use: { channel: process.env.STAY_BROWSER_CHANNEL || undefined },
});
