import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { bookingTestClock, startStayTestSite, testPhoto } from "../stay-test-site.ts";

test("a Guest discovers a hotel, signs in, reserves a room, and cancels it", async ({ page }) => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
  const site = await startStayTestSite(databaseUrl, { clientDirectory: resolve("client/dist"), now: bookingTestClock });
  try {
    const name = `Mandovi Browser Stay ${randomUUID().slice(0, 8)}`;
    const admin = await site.signIn(true);
    const guest = await site.verifiedGuest();
    const city = `Mandovi ${randomUUID().slice(0, 8)}`;
    await site.publishHotel(admin, undefined, name, { city });
    await page.route(/^https:\/\/(?:res\.cloudinary\.com|tile\.openstreetmap\.org)\//, (route) =>
      route.fulfill({ contentType: "image/png", body: testPhoto }));

    await page.goto(site.origin);
    await page.getByLabel("Location").fill(city);
    await page.getByRole("button", { name: "Search hotels" }).click();
    await page.getByRole("link", { name: new RegExp(name) }).click();
    await page.getByRole("link", { name: "Reserve Standard" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.getByLabel("Email").fill(guest.email);
    const password = page.getByLabel("Password", { exact: true });
    await password.fill(guest.password);
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("heading", { name: "Reserve a room" })).toBeVisible();
    await page.getByLabel("Check-in").fill("2030-01-12");
    await page.getByLabel("Check-out").fill("2030-01-14");
    await page.getByLabel("Party size").fill("2");
    await expect(page.getByText("₹7,501", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Confirm booking" }).click();

    await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await expect(page.getByText("₹7,501", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "My bookings" }).click();
    await expect(page.getByRole("heading", { name: "My bookings" })).toBeVisible();
    const historyEntry = page.getByRole("link", { name: new RegExp(name) });
    await expect(historyEntry).toBeVisible();
    await page.getByRole("link", { name: "Cancel booking" }).click();
    await page.getByRole("button", { name: "Cancel booking" }).click();
    await expect(page.getByRole("heading", { name: "Booking cancelled" })).toBeVisible();
    await page.getByRole("link", { name: "My bookings" }).click();
    await expect(historyEntry.getByText("Cancelled", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Cancel booking" })).toHaveCount(0);
    await page.getByRole("link", { name: "Account", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
    await expect(page.getByText(guest.email, { exact: true })).toBeVisible();
    const accountLinks = page.getByRole("navigation", { name: "Account links" });
    await expect(accountLinks.getByRole("link", { name: /My bookings/ })).toBeVisible();
    await expect(accountLinks.getByRole("link", { name: /Site Admin/ })).toHaveCount(0);
  } finally {
    await site.close();
  }
});
