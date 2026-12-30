import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { listingDetail } from "../../shared/listings.ts";
import { startStayTestSite, testPhoto } from "../stay-test-site.ts";

test("a Site Admin saves a draft, publishes it, updates a Room Type, and archives it", async ({ page }) => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
  const site = await startStayTestSite(databaseUrl, { clientDirectory: resolve("client/dist") });
  try {
    const adminCookie = await site.signIn(true);
    const separator = adminCookie.indexOf("=");
    assert.ok(separator > 0);
    await page.context().addCookies([{ name: adminCookie.slice(0, separator), value: adminCookie.slice(separator + 1), url: site.origin }]);
    await page.route(/^https:\/\/(?:res\.cloudinary\.com|api\.cloudinary\.com|tile\.openstreetmap\.org)\//, (route) =>
      route.fulfill({ contentType: "image/png", body: testPhoto }));

    const hotel = `Editor Stay ${randomUUID().slice(0, 8)}`;
    await page.goto(`${site.origin}/admin`);
    await page.getByLabel("New hotel name").fill(hotel);
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByRole("heading", { name: "Edit Hotel Listing" })).toBeVisible();

    await page.getByLabel("Address", { exact: true }).fill("12 Bay Road");
    await page.getByLabel("Latitude").fill("15.49");
    await page.getByLabel("Longitude").fill("73.82");
    await page.getByLabel("Wi-Fi").check();
    await page.getByRole("button", { name: "Add Room Type" }).click();
    await page.getByRole("button", { name: "Add Room Type" }).click();
    for (const [index, roomName] of ["Standard", "Suite"].entries()) {
      const room = page.getByRole("group", { name: `Room Type ${index + 1}`, exact: true });
      await room.getByLabel("Room Type name").fill(roomName);
      await room.getByLabel("Nightly rate (₹)").fill("3750");
    }
    await page.getByLabel("Upload photos").setInputFiles([1, 2, 3].map((number) => ({
      name: `hotel-${number}.png`, mimeType: "image/png", buffer: testPhoto,
    })));
    await expect(page.getByRole("heading", { name: "Photos (3 of 3)" })).toBeVisible();

    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Address", { exact: true })).toHaveValue("12 Bay Road");
    const adminUrl = page.url();
    await page.getByRole("button", { name: "Publish listing" }).click();

    await expect(page.getByRole("heading", { name: hotel })).toBeVisible();
    await expect(page.getByRole("img", { name: `${hotel}, photo 1` })).toBeVisible();
    await expect(page.getByRole("link", { name: "Reserve Standard" })).toBeVisible();
    const publicUrl = page.url();

    await page.goto(adminUrl);
    const standard = page.getByRole("group", { name: "Standard", exact: true });
    await standard.getByLabel("Nightly rate (₹)").fill("4200.50");
    await standard.getByLabel("Rooms of this type").fill("12");
    await standard.getByRole("button", { name: "Save changes" }).click();
    await expect(standard.getByRole("status")).toHaveText("Room Type updated.");
    await page.reload();
    await expect(standard.getByLabel("Nightly rate (₹)")).toHaveValue("4200.5");
    await expect(standard.getByLabel("Rooms of this type")).toHaveValue("12");

    const suite = page.getByRole("group", { name: "Suite", exact: true });
    await suite.getByLabel("Nightly rate (₹)").fill("4500");
    const hotelId = new URL(publicUrl).pathname.split("/").at(-1);
    assert.ok(hotelId);
    const publicListing = listingDetail.parse(await (await site.api(`/api/listings/${hotelId}`)).json());
    const suiteType = publicListing.roomTypes.find((roomType) => roomType.name === "Suite");
    assert.ok(suiteType);
    const otherAdmin = await site.signIn(true);
    const otherUpdate = await site.api(`/api/admin/listings/${hotelId}/room-types/${suiteType.id}`, "PATCH", otherAdmin, {
      capacity: 14, nightlyRatePaise: 460000,
    });
    assert.equal(otherUpdate.status, 204);
    await standard.getByLabel("Rooms of this type").fill("13");
    await standard.getByRole("button", { name: "Save changes" }).click();
    await expect(standard.getByRole("status")).toHaveText("Room Type updated.");
    await expect(suite.getByLabel("Rooms of this type")).toHaveValue("14");
    await expect(suite.getByLabel("Nightly rate (₹)")).toHaveValue("4500");
    await suite.getByRole("button", { name: "Save changes" }).click();
    await expect(suite.getByRole("status")).toHaveText("Room Type updated.");
    await page.reload();
    await expect(suite.getByLabel("Rooms of this type")).toHaveValue("14");
    await expect(suite.getByLabel("Nightly rate (₹)")).toHaveValue("4500");

    const archiveTrigger = page.getByRole("button", { name: "Archive listing" });
    await archiveTrigger.click();
    const confirmation = page.getByRole("alertdialog", { name: "Archive this hotel listing?" });
    await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(archiveTrigger).toBeFocused();
    await archiveTrigger.click();
    await confirmation.getByRole("button", { name: "Archive listing" }).click();
    await expect(page.getByText("Archived", { exact: true })).toBeVisible();

    await page.goto(publicUrl);
    await expect(page.getByRole("heading", { name: "Hotel listing not found" })).toBeVisible();
  } finally {
    await site.close();
  }
});
