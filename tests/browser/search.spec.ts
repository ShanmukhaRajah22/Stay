import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { startStayTestSite, testPhoto } from "../stay-test-site.ts";

test("hotel filters and numbered pages survive a shared URL", async ({ page }) => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
  const site = await startStayTestSite(databaseUrl, { clientDirectory: resolve("client/dist") });
  try {
    const city = `Search Bay ${randomUUID().slice(0, 8)}`;
    const admin = await site.signIn(true);
    await Promise.all(Array.from({ length: 11 }, (_, index) =>
      site.publishHotel(admin, undefined, `Bay Hotel ${String(index + 1).padStart(2, "0")}`, { city, amenities: ["wifi"] })));
    await page.route(/^https:\/\/res\.cloudinary\.com\//, (route) => route.fulfill({ contentType: "image/png", body: testPhoto }));
    await page.setViewportSize({ width: 320, height: 940 });
    await page.goto(site.origin);

    await page.getByLabel("Location").fill(city);
    const form = page.getByRole("form", { name: "Hotel search", exact: true });
    assert.ok(await form.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return [...element.querySelectorAll("input")].every((input) => input.getBoundingClientRect().right <= bounds.right);
    }), "Search fields stay inside the form at 320px");
    await page.getByLabel("Guests").fill("2.0");
    await page.getByLabel("Max per night (₹)").fill("1e4");
    await page.getByLabel("Wi-Fi").check();
    await page.getByRole("button", { name: "Search hotels" }).click();
    await expect(page).toHaveURL(/\?location=.*&partySize=2&maxRate=10000&amenity=wifi$/);
    const results = page.getByRole("region", { name: "Search results" });
    await expect(results.getByRole("link", { name: /Bay Hotel/ })).toHaveCount(9);
    await expect(results.getByText("Add dates to check availability.")).toBeVisible();

    const pages = results.getByRole("navigation", { name: "Search result pages" });
    await pages.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/&page=2$/);
    await expect(pages.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await expect(results.getByRole("link", { name: /Bay Hotel/ })).toHaveCount(2);
    await expect(results.getByRole("link", { name: /Bay Hotel 10/ })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Location")).toHaveValue(city);
    await expect(page.getByLabel("Guests")).toHaveValue("2");
    await expect(page.getByLabel("Wi-Fi")).toBeChecked();
    await expect(results.getByRole("link", { name: /Bay Hotel/ })).toHaveCount(2);
    await page.getByLabel("Beach view").check();
    await page.getByRole("button", { name: "Search hotels" }).click();
    await expect(page).not.toHaveURL(/page=2/);
    await expect(results.getByText("Suite", { exact: true })).toHaveCount(9);
    await expect(results.getByText("Standard", { exact: true })).toHaveCount(0);
  } finally {
    await site.close();
  }
});
