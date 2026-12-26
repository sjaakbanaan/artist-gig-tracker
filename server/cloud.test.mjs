import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, manifest, submit } from "./cloud.mjs";
const key = "a".repeat(43),
  trial = "b".repeat(43);
const hash = (v) => createHash("sha256").update(v).digest("hex");
const today = "2026-12-26",
  slot = "trial:test",
  url = "https://ra.co/dj/imanu/tour-dates";
const gig = {
  url,
  city: "Perth",
  venue: "Park",
  date: "2027-01-01",
  country: "AU",
};
function fixture() {
  const state = {
    artists: [
      {
        name: "IMANU",
        gigs: [],
        sources: [{ url }, { url: "https://example.com" }],
      },
    ],
    decisions: {},
    queue: { pending: [], runs: [] },
  };
  const { run } = manifest(state.artists, today, slot);
  return {
    state,
    body: { run, results: [{ id: 0, status: "ok", gigs: [gig] }] },
  };
}
test("weekly access is only available on Amsterdam Sunday mornings", () => {
  const policy = { weekly: hash(key), trial: hash(trial), until: 100 };
  for (const day of ["2026-12-27T09:00Z", "2027-07-04T08:00Z"])
    assert.ok(access("Bearer " + key, policy, new Date(day)));
  for (const day of [
    "2026-12-26T09:00Z",
    "2026-12-27T11:00Z",
    "2027-07-04T10:00Z",
  ])
    assert.equal(access("Bearer " + key, policy, new Date(day)), null);
  assert.equal(access("Bearer " + trial, policy, new Date(101)), null);
  assert.equal(access(null, policy, new Date()), null);
});
test("publish once, no replay, next scan deduplicates", () => {
  const { state, body } = fixture();
  assert.equal(submit(state, body, today, slot).published, 1);
  assert.throws(() => submit(state, body, today, slot), /Already/);
  body.run = manifest(state.artists, today, "next").run;
  assert.equal(submit(state, body, today, "next").published, 0);
  assert.equal(state.artists[0].gigs.length, 1);
});
test("reject stale, incomplete and foreign data", () => {
  const { state, body } = fixture();
  for (const b of [
    { ...body, run: "fake" },
    { ...body, results: [] },
    {
      ...body,
      results: [
        {
          id: 0,
          status: "ok",
          gigs: [{ ...gig, url: "https://example.org/" }],
        },
      ],
    },
  ])
    assert.throws(() => submit(state, b, today, slot));
  assert.equal(state.artists[0].gigs.length, 0);
});
