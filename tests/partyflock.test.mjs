import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../server/scrapers/extract.mjs";
import { sourceUrl } from "../server/scrapers/partyflock.mjs";
import { collectManual, publishManual } from "../shared/manualScan.mjs";

const url = "https://partyflock.nl/artist/194115:ring-noord?utm_source=chatgpt.com";
const day = "2026-12-27";
function event(date, status = "EventScheduled", note = "") {
  return `<tbody itemprop="performerIn" itemtype="https://schema.org/Event">
    <tr><td>
      <meta itemprop="eventStatus" content="https://schema.org/${status}">
      <meta itemprop="startDate" content="${date}T00:15:00+02:00">
      <a href="/party/496729:Wilde-Weide"><span itemprop="name">Wilde Weide</span></a>
      <span itemprop="location">
        <meta itemprop="name" content="Netl">
        <meta itemprop="addressLocality" content="Kraggenburg">
        <span itemprop="addressCountry"><meta itemprop="alternateName" content="NL"></span>
      </span>
    </td></tr>
    <tr class="lineuprow"><td>${note}</td></tr>
  </tbody>`;
}

test("Partyflock keeps local dates and excludes past and cancelled events", () => {
  assert.equal(sourceUrl(url), url.split("?")[0]);
  const html = `<table>${event("2025-01-01")}${event("2027-01-01", "EventCancelled")}${event("2027-07-03")}</table>`;
  assert.deepEqual(extract(html, url, "table", day).gigs, [{
    date: "2027-07-03", venue: "Wilde Weide", city: "Kraggenburg", country: "NL",
    url: "https://partyflock.nl/party/496729:Wilde-Weide", uncertain: false,
  }]);
});

test("artist sync queues multi-day lineups and preserves unrelated reviews", async () => {
  const name = "Ring Noord";
  const artist = { name, sources: [{ url }], gigs: [] };
  const other = { name: "Other", sources: [], gigs: [] };
  const pending = { artist: other.name, date: "2025-01-01", id: "other" };
  const html = `<table>${event("2027-07-03", "EventScheduled", "verdeeld over alle dagen")}</table>`;
  const items = await collectManual([artist], () => extract(html, url, "", day));
  const result = publishManual(JSON.stringify([artist, other]), items,
    { pending: [pending], runs: [] }, {}, day, name);
  assert.equal(result.summary.review, 1);
  assert.equal(result.summary.published, 0);
  assert.deepEqual(result.artists[1], other);
  assert.deepEqual(result.queue.pending[0], pending);
  assert.equal(result.queue.pending[1].artist, name);
});

test("Partyflock falls back to the location when the event link has no title", () => {
  const html = `<table>${event("2027-07-03").replace("Wilde Weide", "")}</table>`;
  assert.equal(extract(html, url, "", day).gigs[0].venue, "Netl");
});
