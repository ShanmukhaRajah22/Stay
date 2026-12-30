import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { createServer as createViteServer } from "vite";

test("Vite loads the homepage JavaScript and forwards search requests to the API", async ({ page }) => {
  const cacheDir = await mkdtemp(join(tmpdir(), "stay-vite-test-"));
  const api = createServer((request, response) => {
    if (request.url === "/api/search") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        hotels: [], page: 1, totalPages: 1, total: 0, availabilityChecked: false,
      }));
    } else if (request.url !== "/api/search/ai") {
      response.writeHead(404).end();
    }
    // Leave optional AI status pending. The regular search should still render.
  });
  api.listen(0, "127.0.0.1");

  let vite: Awaited<ReturnType<typeof createViteServer>> | undefined;
  const previousPort = process.env.PORT;
  try {
    await once(api, "listening");
    const apiAddress = api.address();
    assert.ok(apiAddress && typeof apiAddress !== "string");
    process.env.PORT = String(apiAddress.port);
    vite = await createViteServer({
      root: resolve("client"),
      configFile: resolve("vite.config.ts"),
      cacheDir,
      server: { port: 0, hmr: false },
    });
    await vite.listen();
    const devAddress = vite.httpServer?.address();
    assert.ok(devAddress && typeof devAddress !== "string");

    await page.goto(`http://127.0.0.1:${devAddress.port}/`);
    await expect(page.getByRole("heading", { name: "Find a hotel" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pick a destination" })).toBeVisible();
    await expect(page.getByRole("contentinfo").getByText("Stay.", { exact: true })).toBeVisible();
    await expect(page.getByText("No hotels have been published yet.")).toBeVisible();
  } finally {
    if (previousPort === undefined) delete process.env.PORT;
    else process.env.PORT = previousPort;
    await vite?.close();
    api.closeAllConnections();
    await new Promise<void>((done) => api.close(() => done()));
    await rm(cacheDir, { recursive: true, force: true });
  }
});
