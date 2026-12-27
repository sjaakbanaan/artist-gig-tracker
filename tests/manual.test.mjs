import test from "node:test";
import assert from "node:assert/strict";
import { collectManual, publishManual } from "../shared/manualScan.mjs";

test("manual scan publishes once, queues uncertain gigs and skips weekly sources", async () => {
  const sources = ["https://example.org", "https://ra.co/dj/test"].map(
    (url) => ({ url, selector: "" }),
  );
  const artists = [{ name: "Test", sources, gigs: [] }];
  const gig = {
    date: "2027-01-02", venue: "Club", city: "Amsterdam",
    country: "NL", url: "https://example.org/show",
  };
  const items = await collectManual(artists, async () => ({
    gigs: [
      gig,
      { ...gig, date: "2027-02-02", performers: ["Other"] },
      { ...gig, date: "2027-03-02", country: "" },
      { ...gig, date: "2027-04-02" },
      { ...gig, date: "2027-04-02", venue: "Other venue" },
    ],
    links: [],
  }));
  assert.equal(items.length, 5);
  const run = (state) => publishManual(
    JSON.stringify(state.artists), items, state.queue, {}, "2027-01-01",
  );
  const first = run({ artists, queue: { pending: [], runs: [] } });
  assert.equal(first.summary.published, 1);
  assert.equal(first.added[0].gig.date, gig.date);
  assert.equal(first.summary.review, 4);
  assert.equal(artists[0].gigs.length, 0);
  const second = run(first);
  assert.equal(second.summary.published, 0);
  assert.equal(second.summary.review, 0);
  assert.equal(second.queue.pending.length, 4);
});
