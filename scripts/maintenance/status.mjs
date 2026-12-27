import { withWorker } from "./worker.mjs";

await withWorker(async (db) => {
  const { artists, queue, decisions, history } = await db.status();
  console.log("Latest daily scan:", history[0]?.at ?? "none");
  console.log("Latest weekly scan:", queue.runs[0]?.at ?? "none");
  console.table(artists.map(({ name, gigs, sources }) => ({
    name, gigs: gigs.length, sources: sources.length,
  })));
  console.table(queue.pending.filter((gig) => !decisions[gig.id])
    .map(({ artist, date, city, venue }) => ({ artist, date, city, venue })));
});
