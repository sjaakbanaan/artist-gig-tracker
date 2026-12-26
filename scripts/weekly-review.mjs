import { withWorker, entries } from "./weekly-store.mjs";
import { localDate, publish } from "../server/publish.mjs";
import { mergeRun } from "../review.ts";
import { readFileSync } from "node:fs";
const { items, issues } = JSON.parse(readFileSync(0, "utf8"));
const today = localDate();
const save = process.argv.includes("--save");
function apply(state) {
  const artists = entries(state.artists, today);
  const checked = mergeRun(
    { pending: [], runs: [] },
    artists,
    today,
    items,
    issues,
    state.decisions,
  );
  const summary = publish(state, checked.pending, today);
  for (const a of state.artists)
    for (const s of a.sources) {
      if (
        artists.some(
          (e) => e.name === a.name && e.urls.includes(s.url.split(/[?#]/)[0]),
        )
      )
        s.lastChecked = checked.runs[0].at;
    }
  const run = { ...checked.runs[0], ...summary };
  state.queue.runs = [run, ...state.queue.runs].slice(0, 52);
  return run;
}
const run = await withWorker(async (db) =>
  save
    ? db.commit(apply)
    : apply({
        artists: await db.artists(),
        queue: { pending: [], runs: [] },
        decisions: {},
      }),
);
console.log(JSON.stringify({ saved: save, run }));
