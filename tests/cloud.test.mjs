import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, manifest, submit } from "../server/cloud.mjs";
const key = "a".repeat(43);
const hash = (v) => createHash("sha256").update(v).digest("hex");
const today = "2026-12-26",
  slot = "weekly:2026-12-27",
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
  const policy = { weekly: hash(key) };
  for (const day of ["2026-12-27T09:00Z", "2027-07-04T08:00Z"])
    assert.ok(access("Bearer " + key, policy, new Date(day)));
  for (const day of [
    "2026-12-26T09:00Z",
    "2026-12-27T11:00Z",
    "2027-07-04T10:00Z",
  ])
    assert.equal(access("Bearer " + key, policy, new Date(day)), null);
  assert.equal(access("Bearer " + "b".repeat(43), policy, new Date("2026-12-27T09:00Z")), null);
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

test("LiveOnPulse artist pages go to the weekly check only, with opt-out", async () => {
  const { modeFor } = await import("../shared/modes.mjs");
  const { collect } = await import("../server/daily.mjs");
  const { state } = fixture();
  const url = "https://liveonpulse.com/artists/djrum";
  const source = { url: url + "?utm_source=test", mode: "browser" };
  state.artists = [{ name: "Djrum", sources: [source], gigs: [] }];
  assert.equal(modeFor(source), "manual");
  assert.deepEqual(await collect(state.artists, () => assert.fail()), []);
  const { sources, run } = manifest(state.artists, today, slot);
  assert.deepEqual(sources.map((s) => s.url), [url]);
  const show = { ...gig, city: "Amsterdam", venue: "RADION", country: "NL", url };
  const body = { run, results: [{ id: 0, status: "partial", gigs: [show] }] };
  assert.equal(submit(state, body, today, slot).published, 1);
  source.weekly = false;
  assert.equal(manifest(state.artists, today, slot).sources.length, 0);
  for (const other of ["liveonpulse.com.evil.test", "edmtrain.com", "www.skiddle.com"])
    assert.equal(modeFor({ url: "https://" + other + "/artists/djrum" }), "auto");
});

test("weekly Instagram check accepts profiles, reports missing access and rejects unrelated links", async () => {
  const { manualOnly } = await import("../shared/modes.mjs");
  const url = "https://www.instagram.com/imanunami/";
  const { state } = fixture();
  state.artists[0].sources = [{ url }];
  assert.equal(manualOnly(url), true);
  assert.equal(manualOnly("https://www.instagram.com/p/abc/"), false);
  assert.equal(manualOnly("https://instagram.com.evil.test/imanunami/"), false);
  const { run, sources } = manifest(state.artists, today, slot);
  assert.equal(sources[0].url, url);
  const result = { id: 0, status: "ok", gigs: [{ ...gig, url: "https://instagram.com/other/" }] };
  assert.throws(() => submit(state, { run, results: [result] }, today, slot));
  const missing = { id: 0, status: "missing", gigs: [] };
  assert.equal(submit(state, { run, results: [missing] }, today, slot).published, 0);
  assert.equal(state.queue.runs[0].issues.length, 1);
});
