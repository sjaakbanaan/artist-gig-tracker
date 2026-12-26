import test from "node:test";
import assert from "node:assert/strict";
import { due, collect, finish } from "./daily.mjs";
import { publish } from "./publish.mjs";
const source = { url: "https://example.org/", mode: "auto", selector: "" };
const item = {
  date: "2027-01-01",
  city: "Perth",
  venue: "Langley Park",
  url: source.url,
  country: "AU",
  artist: "IMANU",
  source: source.url,
};
const fresh = () => ({
  artists: [
    {
      name: "IMANU",
      sources: [source, { url: "https://ra.co/dj/imanu" }],
      gigs: [],
    },
  ],
  queue: { pending: [] },
  history: [],
  decisions: {},
});
test("6am Amsterdam in both seasons", () => {
  for (const [date, hour] of [
    ["2027-01-01", 5],
    ["2027-07-01", 4],
  ])
    for (const h of [4, 5])
      assert.equal(due(new Date(date + "T0" + h + ":00Z")), hour === h);
});
test("daily publication is idempotent and skips manual sites", async () => {
  const state = fresh();
  const rows = await collect(state.artists, async () => ({
    method: "HTML",
    gigs: [item],
  }));
  assert.equal(rows.length, 1);
  assert.equal(finish(state, rows, "2026-12-26").published, 1);
  assert.equal(finish(state, rows, "2026-12-26"), undefined);
  assert.equal(finish(state, rows, "2026-12-27").published, 0);
});
test("ambiguous venues and ignored items never publish", () => {
  const state = fresh();
  assert.equal(
    publish(state, [item, { ...item, venue: "Other" }], "2026-12-26").review,
    2,
  );
  const next = fresh();
  next.decisions[state.queue.pending[0].id] = "ignored";
  assert.equal(publish(next, [item], "2026-12-26").published, 0);
});
