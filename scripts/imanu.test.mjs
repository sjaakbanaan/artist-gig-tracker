import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, request } from "./imanu.mjs";

const today = "2026-12-26";
const source = "https://ra.co/dj/imanu/tour-dates";
const shows = [
  ["2026-12-27", "Brisbane", "The Brightside"],
  ["2027-01-01", "Perth", "Langley Park"],
  ["2027-01-08", "Hobart", "Altar Bar"],
  ["2027-02-06", "London", "The Cause"],
].map(([date, city, venue]) => ({ date, city, venue, country: "", source }));
const artist = { name: "IMANU", gigs: shows.slice(2) };
function fixture(gigs, url = source) {
  return {
    status: "completed",
    output: [
      {
        type: "web_search_call",
        status: "completed",
        action: { sources: [{ url }] },
      },
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify({ gigs }) }],
      },
    ],
  };
}
test("only one index search on RA", () => {
  const body = request(today);
  assert.equal(body.max_tool_calls, 1);
  assert.equal(body.tools[0].external_web_access, false);
  assert.deepEqual(body.tools[0].filters.allowed_domains, ["ra.co"]);
});
test("compares four sample shows without accepting stale or unrelated data", async () => {
  const { report, skipped } = await compare(
    fixture([
      ...shows,
      { ...shows[0], source: "https://ra.co/dj/other" },
      { ...shows[0], date: "2025-01-01" },
    ]),
    artist,
    today,
  );
  assert.equal(report.known, 2);
  assert.equal(skipped, 2);
  assert.deepEqual(
    report.hits.map((h) => h.gig.city),
    ["Brisbane", "Perth"],
  );
});
test("a model-supplied URL alone is insufficient", async () => {
  await assert.rejects(
    compare(
      fixture(shows, "https://ra.co/dj/imanu/past-events"),
      artist,
      today,
    ),
    /zoekbronnen/,
  );
});
