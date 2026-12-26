import { scan } from "../scan.ts";
import { listing, publish } from "./publish.mjs";

export async function collectManual(artists, preview, progress) {
  const items = [];
  await scan(artists, async (source, artist) => {
    const result = await preview(source);
    for (const gig of result.gigs)
      items.push(listing(artist, source.url, gig));
    return result;
  }, progress);
  return items;
}

// Work on fresh copies on every Firestore transaction retry.
export function publishManual(snapshot, items, queue, decisions, today, artistName) {
  const artists = JSON.parse(snapshot);
  const lengths = artists.map((a) => a.gigs.length);
  const selected = artistName === undefined ? artists : artists.filter((a) => a.name === artistName);
  if (artistName !== undefined && selected.length !== 1)
    throw Error("Sync requires a unique artist name.");
  const scoped = artistName === undefined ? queue : {
    ...queue, pending: queue.pending.filter((p) => p.artist === artistName),
  };
  const summary = publish({ artists: selected, queue: scoped, decisions }, items, today);
  if (scoped !== queue)
    queue.pending = [...queue.pending.filter((p) => p.artist !== artistName), ...scoped.pending];
  const added = artists.flatMap((a, i) =>
    a.gigs.slice(lengths[i]).map((gig) => ({ artist: a.name, gig })),
  );
  return { artists, queue, decisions, summary, added };
}
