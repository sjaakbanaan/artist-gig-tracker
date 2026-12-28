import test from "node:test";
import assert from "node:assert/strict";
import { claim, message, notify } from "../server/telegram.mjs";

const gig = {
  date: "2099-01-01", venue: "RADION", city: "Amsterdam", country: "NL",
  url: "https://example.org/show", added: 123,
};
function fixture() {
  const artists = [{ name: "Djrum", gigs: [] }];
  let state = null;
  return {
    gigs: artists[0].gigs,
    telegram: async (apply) => {
      const next = apply(artists, structuredClone(state));
      state = next.state;
      return next.result;
    },
  };
}

test("initial agenda, past gigs, corrections and foreign shows are silent", async () => {
  const db = fixture();
  db.gigs.push({ ...gig });
  assert.equal(await notify(db, assert.fail), 0);
  db.gigs[0].venue = "RADION Amsterdam";
  db.gigs.push({ ...gig, date: "2000-01-01" }, { ...gig, country: "BE", city: "Gent" });
  assert.equal(await notify(db, assert.fail), 0);
});

test("retry failed delivery, avoid overlapping sends, don't notify twice", async () => {
  const db = fixture();
  await notify(db, assert.fail);
  db.gigs.push({ ...gig, country: "Nederland" });
  await assert.rejects(notify(db, async () => { throw Error("offline"); }));
  assert.equal(await notify(db, async (g) => {
    assert.match(message(g), /Djrum.*\n.*1 januari 2099\nRADION · Amsterdam/);
    assert.ok(message(g).includes(gig.url));
    assert.equal(await notify(db, assert.fail), 0);
  }), 1);
  assert.equal(await notify(db, assert.fail), 0);
});

test("batch timestamps don't suppress new gigs and expired leases recover", () => {
  const now = Date.now();
  const artists = [{ name: "Test", gigs: [gig] }];
  const { state } = claim(artists, null, now, "first");
  artists[0].gigs.push({ ...gig, country: "The Netherlands", venue: "Paradiso" });
  assert.equal(claim(artists, state, now, "second").result.length, 1);
  assert.equal(claim(artists, state, now + 121000, "third").result.length, 1);
});

test("hourly schedule and private /start webhook", async (t) => {
  const { config } = await import("../netlify/functions/telegram.mjs");
  const { default: handle } = await import("../netlify/functions/telegram-start.mjs");
  assert.equal(config.schedule, "10 * * * *");
  const original = process.env;
  process.env = { ...original, TELEGRAM_WEBHOOK_SECRET: "test", TELEGRAM_CHAT_ID: "123", TELEGRAM_BOT_TOKEN: "dummy" };
  t.after(() => { process.env = original; });
  const send = t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true }));
  const post = (id, secret, text = "/start", type = "private") => handle(
    new Request("https://example.org", {
      method: "POST",
      headers: { "X-Telegram-Bot-Api-Secret-Token": secret },
      body: JSON.stringify({ message: { chat: { id, type }, text } }),
    }),
  );
  assert.equal((await post(123, "fake")).status, 403);
  await post(123, "test", "hello");
  await post(321, "test");
  await post(123, "test", "/start", "group");
  assert.equal(send.mock.callCount(), 0);
  assert.equal((await post(123, "test")).status, 200);
  assert.equal(send.mock.callCount(), 1);
  assert.equal(JSON.parse(send.mock.calls[0].arguments[1].body).chat_id, "123");
});

test("country changes skip existing gigs, preserve pending deliveries and allow pausing", async () => {
  const { changeCountries, selectedCountries } = await import("../shared/telegramSettings.ts");
  const belgian = { ...gig, city: "Gent", country: "België", url: "" };
  const artists = [{ name: "Djrum", gigs: [gig, belgian] }];
  const raw = JSON.stringify({ seen: [], lease: null });
  assert.deepEqual(selectedCountries(raw), ["NL"]);
  const updated = changeCountries(raw, ["BE", "NL"], artists, "2026-01-01");
  const state = JSON.parse(updated);
  artists[0].gigs.push({ ...belgian, city: "Brussels", country: "Belgium" });
  const result = claim(artists, structuredClone(state), Date.now(), "test").result;
  assert.deepEqual(result.map((g) => g.city), ["Amsterdam", "Brussels"]);
  assert.match(message(result[1]), /^🇧🇪 .*#BE$/s);
  const off = changeCountries(updated, [], artists, "2026-01-01");
  assert.deepEqual(selectedCountries(off), []);
  assert.deepEqual(claim(artists, JSON.parse(off), Date.now(), "test").result, []);
});
