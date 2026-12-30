import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { bookingTestClock, startStayTestSite } from "../tests/stay-test-site.ts";
import { createGroqSearch } from "./integrations/groq-search.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
let site: Awaited<ReturnType<typeof startStayTestSite>>;
let admin: string;
let allow = true;
let plan: unknown;
let providerError: Error | undefined;
const prompts: string[] = [];

before(async () => {
  site = await startStayTestSite(databaseUrl, {
    now: bookingTestClock,
    aiSearch: {
      analyze: async (prompt: string) => {
        prompts.push(prompt);
        if (providerError) throw providerError;
        return plan;
      },
      checkLimit: async () => ({ success: allow, reset: Date.now() + 10_000 }),
    },
  });
  admin = await site.signIn(true);
});

after(async () => { await site?.close(); });

test("AI search returns the real matching Room Types and keeps Guest details out of the provider request", async () => {
  const city = `Panjim ${randomUUID()}`;
  const { hotelId } = await site.publishHotel(admin, undefined, "Panoramic Lodge", { city, amenities: ["wifi", "parking"] });
  plan = { availabilityRequested: false, filters: { location: city, amenities: ["wifi", "parking"], maxNightlyRatePaise: 1_000_000, beachView: true } };
  const email = "guest-fixture@example.test";
  const response = await site.api("/api/search/ai", "POST", admin, {
    prompt: `Beach-view hotels in ${city} under ₹10,000 with Wi-Fi and parking. Contact ${email}.`,
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.kind, "results");
  assert.equal(result.results.availabilityChecked, false);
  assert.deepEqual(result.results.hotels.map(({ id }: { id: string }) => id), [hotelId]);
  assert.deepEqual(result.results.hotels[0].roomTypes.map(({ name }: { name: string }) => name), ["Suite"]);
  assert.equal(prompts.length, 1);
  assert.ok(!prompts[0].includes(email));
  assert.ok(!prompts[0].includes(admin));
});

test("availability requests need real dates and invalid model output cannot trigger a search", async () => {
  plan = { availabilityRequested: true, filters: { location: "Panjim", amenities: ["wifi"] } };
  const ask = (prompt: string) => site.api("/api/search/ai", "POST", undefined, { prompt });
  const missing = await ask("Are any rooms available in Panjim?");
  assert.equal(missing.status, 200);
  assert.deepEqual(await missing.json(), { kind: "needs-dates", filters: { location: "Panjim", amenities: ["wifi"] } });
  assert.equal((await (await ask("Is there a room left in Panjim?")).json()).kind, "needs-dates");
  const dated = await ask("Rooms in Panjim from 2030-01-12 to 2030-01-14");
  assert.equal(dated.status, 200);
  assert.equal((await dated.json()).results.availabilityChecked, true);
  const writtenDates = await ask("Rooms in Panjim from May 14 to May 16, 2030");
  assert.deepEqual((await writtenDates.json()).filters.dates, { checkIn: "2030-05-14", checkOut: "2030-05-16" });
  const browsing = await ask("Browse hotels in Panjim with Wi-Fi available for two people under ₹6,000 nightly");
  assert.equal((await browsing.json()).kind, "results");
  plan = { availabilityRequested: false, filters: { location: "Panjim" } };
  assert.equal((await (await ask("Find hotels in Panjim with 24-hour check-in")).json()).kind, "results");

  plan = { availabilityRequested: false, filters: { amenities: ["not-an-amenity"] } };
  const invalid = await ask("Find me a hotel");
  assert.equal(invalid.status, 503);
  assert.match((await invalid.json()).message, /hotel filters/);
});

test("personal contact details and reservation references do not reach Groq", async () => {
  plan = { availabilityRequested: false, filters: { location: "Panjim" } };
  const privateRequest = await site.api("/api/search/ai", "POST", undefined, {
    prompt: "My name is Anita Rao. Look up my booking reference STAY-48271.",
  });
  assert.equal(privateRequest.status, 400);
  const contact = await site.api("/api/search/ai", "POST", undefined, {
    prompt: "Find a hotel in Panjim. +91 98765 43210 STAY-48271",
  });
  assert.equal(contact.status, 200);
  assert.ok(!prompts.some((prompt) => /Anita Rao|98765|43210|STAY-48271/.test(prompt)));
});

test("the AI limit blocks provider calls and regular search remains available", async () => {
  allow = false;
  const beforeLimit = prompts.length;
  try {
    const limited = await site.api("/api/search/ai", "POST", undefined, { prompt: "Hotels in Kochi" });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("Retry-After")) > 0);
    assert.equal(prompts.length, beforeLimit);
    assert.equal((await site.api("/api/search?location=Kochi")).status, 200);
  } finally {
    allow = true;
  }
});

test("provider timeouts and disabled AI leave ordinary search available", async () => {
  providerError = new DOMException("Fixture provider timeout", "TimeoutError");
  try {
    const timedOut = await site.api("/api/search/ai", "POST", undefined, { prompt: "Hotels in Kochi" });
    assert.equal(timedOut.status, 503);
    assert.match((await timedOut.json()).message, /hotel filters/);
    assert.equal((await site.api("/api/search?location=Kochi")).status, 200);
  } finally {
    providerError = undefined;
  }

  const disabled = await startStayTestSite(databaseUrl);
  try {
    assert.deepEqual(await (await disabled.api("/api/search/ai")).json(), { enabled: false });
    const unavailable = await disabled.api("/api/search/ai", "POST", undefined, { prompt: "Hotels in Kochi" });
    assert.equal(unavailable.status, 503);
    assert.equal((await disabled.api("/api/search?location=Kochi")).status, 200);
  } finally {
    await disabled.close();
  }
});

test("the Groq adapter asks for the search tool in a single AI SDK request", async () => {
  const toolInput = { availabilityRequested: false, filters: { location: "Panjim", amenities: ["wifi", "parking"], maxNightlyRatePaise: 1_000_000, beachView: true } };
  let requests = 0;
  const analyze = createGroqSearch("fixture-key", "openai/gpt-oss-20b", async (input, options) => {
    requests += 1;
    assert.equal(new URL(String(input)).origin, "https://api.groq.com");
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, "openai/gpt-oss-20b");
    assert.deepEqual(body.tools.map((item: { function: { name: string } }) => item.function.name), ["searchHotels"]);
    assert.equal(body.messages.at(-1).content, "Beach hotels in Panjim");
    return Response.json({
      id: "fixture", model: body.model, created: 1, object: "chat.completion",
      choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", content: null,
        tool_calls: [{ id: "call_fixture", type: "function", function: { name: "searchHotels", arguments: JSON.stringify(toolInput) } }],
      } }],
      usage: { prompt_tokens: 30, completion_tokens: 12, total_tokens: 42 },
    });
  });
  assert.deepEqual(await analyze("Beach hotels in Panjim", AbortSignal.timeout(3000)), toolInput);
  assert.equal(requests, 1);
});
