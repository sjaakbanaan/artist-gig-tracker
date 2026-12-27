import test from "node:test";
import assert from "node:assert/strict";
import { mergeRun } from "../shared/review.ts";
const source = "https://ra.co/dj/imanu/tour-dates";
const gig = {
  artist: "IMANU",
  date: "2027-01-01",
  city: "Perth",
  venue: "Langley Park",
  country: "AU",
  source,
  url: "https://ra.co/events/2582325",
};
const artists = [
  {
    name: "IMANU",
    urls: [source],
    known: [["2027-01-08", "Hobart", "Altar Bar"]],
  },
];
const empty = { pending: [], runs: [] };
const run = (items, queue = empty, decisions = {}) =>
  mergeRun(queue, artists, "2026-12-26", items, [], decisions);
test("review skips known, old and duplicate listings", () => {
  const q = run([
    gig,
    { ...gig, city: "PERTH" },
    { ...gig, date: "2025-01-01" },
    { ...gig, date: "2027-01-08", city: "Hobart", venue: "Altar Bar" },
  ]);
  assert.equal(q.pending.length, 1);
  assert.equal(run([gig], q).runs[0].added, 0);
  assert.equal(q.runs.length, 1);
});
test("decisions persist across weekly checks", () => {
  const q = run([gig]);
  for (const decision of ["accepted", "ignored"])
    assert.equal(
      run([gig], q, { [q.pending[0].id]: decision }).pending.length,
      0,
    );
});
test("rejects foreign source, invalid date and unrelated link", () => {
  for (const patch of [
    { date: "2027-02-31" },
    { source: "https://ra.co/other" },
    { url: "https://fake-ra.co/events/1" },
  ])
    assert.throws(() => run([{ ...gig, ...patch }]));
});
