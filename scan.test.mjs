import test from "node:test";
import assert from "node:assert/strict";
import { scan } from "./scan.ts";
const gig = {
  date: "2027-01-16",
  city: "Zürich",
  venue: "Club",
  country: "CH",
  url: "https://example.org/tickets",
};
const sources = ["a", "b", "c"].map((url) => ({ url, selector: "" }));

test("continues after errors, merges matching sources per artist and leaves input unchanged", async () => {
  const artists = [
    { name: "A", sources, gigs: [gig] },
    { name: "B", sources, gigs: [] },
  ];
  const before = structuredClone(artists);
  const report = await scan(artists, async (s) => {
    if (s.url === "b") throw Error("403");
    return { gigs: [{ ...gig, city: "Zurich" }], links: [] };
  });
  assert.deepEqual(artists, before);
  assert.equal(report.checked, 6);
  assert.equal(report.logs.filter((l) => l.failed).length, 2);
  assert.equal(report.known, 2);
  assert.equal(report.hits.length, 1);
  assert.equal(report.hits[0].artist.name, "B");
  assert.deepEqual(report.hits[0].sources, ["a", "c"]);
  assert.deepEqual(report.hits[0].related, []);
});
test("flags alternate venues and festival dates but keeps later gigs", async () => {
  const report = await scan(
    [{ name: "A", sources: sources.slice(0, 1), gigs: [gig] }],
    async () => ({
      links: [],
      gigs: [
        { ...gig, venue: "Other" },
        { ...gig, date: "2027-01-19" },
        { ...gig, date: "2027-04-01" },
      ],
    }),
  );
  assert.deepEqual(
    report.hits.map((h) => h.related.length),
    [1, 1, 0],
  );
});

import { parseAgenda } from "./manual.ts";
import { extract } from "./extract.mjs";
import { previewSource } from "./netlify/functions/preview.mjs";

test("manual and restricted sources never request a page", async () => {
  const sources = [
    { url: "https://ra.co/dj/x" },
    { url: "https://www.bandsintown.com/a/x", mode: "browser" },
    { url: "https://example.org", mode: "manual" },
  ];
  const result = await scan([{ name: "X", sources, gigs: [] }], () =>
    assert.fail(),
  );
  assert.equal(result.manual, 3);
  assert.equal(
    result.logs.some((l) => l.failed),
    false,
  );
  await assert.rejects(
    previewSource(sources[1], () => assert.fail()),
    /Manual source/,
  );
});
test("manual paste parses dates, rejects invalid rows and deduplicates", () => {
  const r = parseAgenda(
    "16 Jan 2027 | Venue | Amsterdam | NL\n16-01-2027 — Venue — Amsterdam, NL\n31/02/2027 | Test | Test | NL\n2027-03-01\nRoom\nLondon, UK",
    "https://example.org",
  );
  assert.deepEqual(
    r.gigs.map((g) => g.date),
    ["2027-01-16", "2027-03-01"],
  );
  assert.equal(r.rejected.length, 1);
});
test("browser mode extracts a rendered Nitepunk row", async () => {
  const html =
    '<div id="tour-list"><div class="tour-item"><div class="tour-date">JAN 16, 2027</div><div class="tour-venue">Club<div class="city">Zürich, Switzerland</div></div><a class="tour-ticket" href="https://example.org/tickets">Tickets</a></div></div>';
  const result = await previewSource(
    { mode: "browser", url: "https://nitepunk.world/", selector: "#tour-list" },
    (url, selector) => extract(html, url, selector, "2026-12-26"),
  );
  assert.equal(result.method, "Browser");
  assert.deepEqual(result.gigs, [{ ...gig, country: "Switzerland" }]);
});

test("retry uses current sources for the right artist and skips removed or manual links", async () => {
  const { retryArtists, scanProgress } = await import("./scan.ts");
  const source = (url, selector = "") => ({ url, selector });
  const a = { name: "One", gigs: [], sources: [
    source("https://a.com"), source("https://b.com"), source("https://c.com"),
    source("https://d.com"), source("https://e.com", "#good"), source("https://e.com", "#bad"),
  ] };
  const b = { name: "Two", gigs: [], sources: [source("https://a.com")] };
  const report = await scan([a, b], async (s) => {
    if (a.sources.includes(s) && s.url !== "https://b.com" && s.selector !== "#good")
      throw Error("HTTP 429");
    return { gigs: [], links: [] };
  });
  const saved = JSON.parse(JSON.stringify(scanProgress(report)));
  assert.equal("hits" in saved, false);
  a.sources[0].selector = "#fixed";
  a.sources[2].mode = "manual";
  a.sources.splice(3, 1);
  const retry = retryArtists([a, b], saved.logs);
  assert.deepEqual(retry.map((artist) => artist.name), ["One"]);
  assert.deepEqual(retry[0].sources.map((s) => s.selector), ["#fixed", "#bad"]);
});
