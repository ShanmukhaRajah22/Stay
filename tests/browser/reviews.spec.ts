import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { bookingTestClock, startStayTestSite, testPhoto } from "../stay-test-site.ts";

test("the mobile hotel page lets a guest sign in and review a completed stay", async ({ page }) => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
  let now = bookingTestClock();
  const site = await startStayTestSite(databaseUrl, { clientDirectory: resolve("client/dist"), now: () => now });
  try {
    const admin = await site.signIn(true);
    const name = `The Mandovi Riverside Hotel ${randomUUID().slice(0, 8)}`;
    const { hotelId, roomTypeId } = await site.publishHotel(admin, undefined, name);
    const credentials = await site.verifiedGuest();
    const login = await site.api("/api/auth/sign-in/email", "POST", undefined, credentials);
    const cookie = login.headers.getSetCookie().find((value) => value.includes("session_token="))?.split(";", 1)[0];
    assert.ok(cookie);
    const booked = await site.api("/api/bookings", "POST", cookie, {
      checkoutId: randomUUID(), roomTypeId, checkIn: "2030-01-12", checkOut: "2030-01-14", partySize: 2, expectedNightlyRatePaise: 375050,
    });
    assert.equal(booked.status, 201);
    now = new Date("2030-01-14T08:00:00Z");

    await page.setViewportSize({ width: 320, height: 740 });
    await page.route(/^https:\/\/(?:res\.cloudinary\.com|tile\.openstreetmap\.org)\//, (route) =>
      route.fulfill({ contentType: "image/png", body: testPhoto }));
    await page.goto(`${site.origin}/hotels/${hotelId}`);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "Hotel photos" }).getByRole("img")).toHaveCount(3);
    await expect(page.getByRole("link", { name: "Reserve Standard" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Hotel location map" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

    await page.getByRole("link", { name: "Sign in to review" }).click();
    await page.getByLabel("Email").fill(credentials.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${site.origin}/hotels/${hotelId}#reviews`);
    await page.locator("label").filter({ has: page.getByRole("radio", { name: "5 stars" }) }).click();
    await page.getByLabel("Your review").fill("The river view made our morning.");
    await page.getByRole("button", { name: "Post review" }).click();
    const reviews = page.getByRole("region", { name: "Guest reviews" });
    await expect(reviews.getByRole("status")).toHaveText("Thanks for sharing your review.");
    await expect(reviews.getByText("The river view made our morning.")).toBeVisible();
    await expect(reviews.getByText("5.0 / 5")).toBeVisible();
  } finally {
    await site.close();
  }
});
