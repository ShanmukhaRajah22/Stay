import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { bookingTestClock, startStayTestSite, testPhoto } from "../stay-test-site.ts";

test("AI search asks for dates and shows matching hotels through the normal filters", async ({ page }) => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
  const city = `AI Bay ${randomUUID().slice(0, 8)}`;
  const site = await startStayTestSite(databaseUrl, {
    clientDirectory: resolve("client/dist"), now: bookingTestClock,
    aiSearch: {
      analyze: async () => ({ availabilityRequested: true, filters: { location: city, amenities: ["wifi"], beachView: true } }),
      checkLimit: async () => ({ success: true, reset: Date.now() }),
    },
  });
  try {
    const admin = await site.signIn(true);
    await site.publishHotel(admin, undefined, "Vista Test Hotel", { city });
    await page.route(/^https:\/\/res\.cloudinary\.com\//, (route) => route.fulfill({ contentType: "image/png", body: testPhoto }));
    await page.goto(site.origin);
    const prompt = page.getByRole("textbox", { name: "Describe your stay" });
    await expect(prompt).toBeVisible();
    await page.getByRole("button", { name: "Beach views" }).click();
    await expect(prompt).toHaveValue("Beach-view hotels in Panjim under ₹10,000 with Wi-Fi");
    await expect(prompt).toBeFocused();
    await prompt.fill("What beach-view rooms are available?");
    await page.getByRole("button", { name: "Find matches" }).click();
    await expect(page.getByText("What are your check-in and check-out dates?")).toBeVisible();
    await page.getByLabel("AI check-in").fill("2030-01-12");
    await page.getByLabel("AI check-out").fill("2030-01-14");
    await page.getByRole("button", { name: "Check availability" }).click();
    await expect(page).toHaveURL(/checkIn=2030-01-12.*beachView=true/);
    const results = page.getByRole("region", { name: "Search results" });
    await expect(results.getByRole("link", { name: "Vista Test Hotel" })).toBeVisible();
    await expect(results.getByText("Suite", { exact: true })).toBeVisible();
    await expect(results.getByText("Standard", { exact: true })).toHaveCount(0);
  } finally {
    await site.close();
  }
});
