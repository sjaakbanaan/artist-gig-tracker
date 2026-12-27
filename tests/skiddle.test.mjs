import test from "node:test";
import assert from "node:assert/strict";
import { skiddleArtistId } from "../shared/modes.mjs";
import { parseEvents, skiddleClient } from "../server/scrapers/skiddle.mjs";
import { previewSource } from "../netlify/functions/preview.mjs";

const id = "123457672";
const url = "https://www.skiddle.com/artists/Noisia-123457672/";
const event = {
  date: "2099-01-03", cancelled: "0", eventname: "Example",
  artists: [{ artistid: id, name: "Noisia" }],
  link: "https://www.skiddle.com/whats-on/London/Test/Example/1/",
  venue: { town: "London", country: "GB", name: "Test" },
};

test("Skiddle profiles use a strict host and numeric ID", () => {
  assert.equal(skiddleArtistId(url + "?utm_source=test"), id);
  assert.equal(skiddleArtistId("https://skiddle.com/artists/taiki-nulight-123543178/"), "123543178");
  assert.equal(skiddleArtistId(url.replace(".com", ".com.example")), undefined);
  assert.equal(skiddleArtistId(event.link), undefined);
});

test("Skiddle skips duplicates, cancellations and past gigs, verifies artist and festival dates", () => {
  const festival = { ...event, link: "https://www.skiddle.com/festivals/test/",
    enddate: "2099-01-05T12:00:00" };
  const rows = parseEvents([event, event, festival, { ...event, cancelled: "1" },
    { ...event, date: "2020-01-01" }], id, "2099-01-01");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].venue, "Test");
  assert.equal(rows[0].url, event.link);
  assert.equal(rows[1].uncertain, true);
  assert.throws(() => parseEvents([event], "999", "2099-01-01"), /artist/);
});

test("Skiddle sends only the artist ID to a fixed endpoint, paginates, caches and hides errors", async (t) => {
  const original = process.env;
  process.env = { ...original, SKIDDLE_API_KEY: "test-secret" };
  t.after(() => { process.env = original; });
  let calls = 0;
  const client = skiddleClient(async (endpoint) => {
    assert.equal(endpoint.origin, "https://www.skiddle.com");
    assert.equal(endpoint.searchParams.get("a"), id);
    assert.equal(endpoint.searchParams.get("offset"), String(calls++));
    return Response.json({ error: 0, totalcount: 2, results: [{ ...event, link: event.link + calls }] });
  }, async () => {});
  assert.equal((await client(id)).gigs.length, 2);
  assert.equal((await client(id)).gigs.length, 2);
  assert.equal(calls, 2);
  const failed = skiddleClient(async (endpoint) => { throw Error(endpoint.href); });
  await assert.rejects(failed(id), { message: "Skiddle: request failed" });
  delete process.env.SKIDDLE_API_KEY;
  await assert.rejects(previewSource({ url, mode: "browser" }), /missing SKIDDLE_API_KEY/);
  await assert.rejects(previewSource({ url, mode: "manual" }), /Manual source/);
});
