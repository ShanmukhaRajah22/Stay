import assert from "node:assert/strict";
import { z } from "zod";
import { groqSearchModels } from "../shared/ai-search.ts";
import { interpretHotelRequest } from "./features/search/ai-search.service.ts";
import { createGroqSearch } from "./integrations/groq-search.ts";

const apiKey = process.env.GROQ_API_KEY;
if (!apiKey) {
  console.error("Set GROQ_API_KEY in .env to run live AI search evaluations.");
  process.exit(1);
}
const model = z.enum(groqSearchModels).default(groqSearchModels[0]).parse(process.env.GROQ_MODEL);
const analyze = createGroqSearch(apiKey, model);
type SearchEvaluation = Awaited<ReturnType<typeof interpretHotelRequest>>;

const samples: { name: string; prompt: string; check: (outcome: SearchEvaluation) => void }[] = [
  {
    name: "Panjim, nightly budget, amenities, beach view",
    prompt: "Find beach-view hotels in Panjim under ₹10,000 per night with Wi-Fi and parking available.",
    check({ filters, needsDates }) {
      assert.equal(filters.location?.toLowerCase(), "panjim");
      assert.equal(filters.maxNightlyRatePaise, 1_000_000);
      assert.deepEqual([...filters.amenities].sort(), ["parking", "wifi"]);
      assert.equal(filters.beachView, true);
      assert.equal(needsDates, false);
    },
  },
  {
    name: "Missing availability dates",
    prompt: "Do you have any rooms available in Kochi with breakfast?",
    check({ filters, needsDates }) {
      assert.equal(filters.location?.toLowerCase(), "kochi");
      assert.deepEqual(filters.amenities, ["breakfast"]);
      assert.equal(needsDates, true);
    },
  },
  {
    name: "Written dates and group size",
    prompt: "Look for a stay in Jaipur for four guests from January 12 to January 15, 2030, with a pool.",
    check({ filters, needsDates }) {
      assert.equal(filters.location?.toLowerCase(), "jaipur");
      assert.equal(filters.partySize, 4);
      assert.deepEqual(filters.amenities, ["pool"]);
      assert.deepEqual(filters.dates, { checkIn: "2030-01-12", checkOut: "2030-01-15" });
      assert.equal(needsDates, false);
    },
  },
  {
    name: "Shorthand INR and no room availability requested",
    prompt: "Browse hotels in Puducherry for 2 people under 6.5k INR nightly, with breakfast and AC.",
    check({ filters, needsDates }) {
      assert.equal(filters.location?.toLowerCase(), "puducherry");
      assert.equal(filters.partySize, 2);
      assert.equal(filters.maxNightlyRatePaise, 650_000);
      assert.deepEqual([...filters.amenities].sort(), ["air-conditioning", "breakfast"]);
      assert.equal(needsDates, false);
    },
  },
];

console.log(`Evaluating searchHotels with ${model}.`);
for (const sample of samples) {
  try {
    const outcome = await interpretHotelRequest(sample.prompt, analyze);
    sample.check(outcome);
    console.log(`PASS ${sample.name}`);
  } catch (error) {
    console.error(`FAIL ${sample.name}${error instanceof Error ? ` (${error.message})` : ""}`);
    process.exitCode = 1;
  }
}
