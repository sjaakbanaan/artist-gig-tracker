import test from "node:test";
import assert from "node:assert/strict";
import { cacheDashboard, watchDashboard } from "../src/dashboardCache.ts";

const artists = [{ name: "Test", gigs: [], sources: [{ url: "private" }] }];
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("public dashboard cache", async (t) => {
  const events = new EventTarget();
  globalThis.window = Object.assign(events, { setTimeout, clearTimeout });
  globalThis.document = new EventTarget();
  let stored;
  globalThis.localStorage = {
    getItem: () => stored,
    setItem: (_, value) => { stored = value; },
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.localStorage;
  });

  let calls = 0, shown, message;
  const load = async () => { calls++; return artists; };
  const watch = (fetch = load) =>
    watchDashboard(fetch, (rows) => { shown = rows; }, (msg) => { message = msg; });
  let stop = watch();
  await tick();
  stop();
  assert.equal(calls, 1);
  assert.ok(!stored.includes("private"));
  stop = watch();
  await tick();
  stop();
  assert.equal(calls, 1);

  stored = JSON.stringify({ ...JSON.parse(stored), saved: Date.now() - 901000 });
  shown = undefined;
  stop = watch(async () => { throw Error("offline"); });
  assert.equal(shown[0].name, "Test");
  await tick();
  stop();
  assert.match(message, /saved gigs/);

  stop = watch();
  await tick();
  stop();
  assert.equal(calls, 2);

  stored = "invalid";
  let finish;
  stop = watch(() => new Promise((resolve) => { finish = resolve; }));
  cacheDashboard([{ name: "Newer", gigs: [] }]);
  finish(artists);
  await tick();
  stop();
  assert.equal(shown[0].name, "Newer");
});
