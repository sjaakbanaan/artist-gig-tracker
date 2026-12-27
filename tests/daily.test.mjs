import test from "node:test";
import assert from "node:assert/strict";
import { due, collect, finish } from "../server/daily.mjs";
import { publish } from "../shared/publish.mjs";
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

test("Eprom at The Salt Shed publishes once, also after a previous review", async () => {
  const { identity } = await import("../shared/review.ts");
  const short = {
    ...item, artist: "Eprom", date: "2027-02-27", city: "Chicago",
    venue: "The Salt Shed", country: "United States",
  };
  const long = { ...short, venue: "Shed, The Salt Shed (Indoors)", country: "US" };
  const day = "2026-12-26";
  for (const rows of [[long, short], [short, long], [long]]) {
    const state = fresh();
    state.artists[0].name = short.artist;
    if (rows.length === 1)
      state.queue.pending = [short, long].map((g) => ({
        ...g, id: identity(g.artist, g),
      }));
    const summary = publish(state, rows, day);
    assert.equal(summary.published, 1);
    assert.equal(summary.review, 0);
    assert.equal(state.queue.pending.length, 0);
    if (rows.length === 2) assert.equal(state.artists[0].gigs[0].venue, short.venue);
    assert.equal(publish(state, [short, long], day).known, 2);
    assert.equal(state.artists[0].gigs.length, 1);
  }
});

test("generic venue words and different cities do not establish a match", () => {
  for (const [venue, city] of [
    ["Other Club Festival", "Perth"],
    ["Langley Club Festival", "Sydney"],
  ]) {
    const state = fresh();
    const result = publish(state, [
      { ...item, venue: "Langley Club Festival" },
      { ...item, venue, city },
    ], "2026-12-26");
    assert.equal(result.review, 2);
    assert.equal(result.published, 0);
  }
});
