import { compareListings } from "../scan.ts";
import { identity } from "../review.ts";

export function localDate(now = new Date()) {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
}
export function publish(state, items, today = localDate()) {
  const result = { published: 0, review: 0, known: 0, skipped: 0 };
  const pending = state.queue.pending.filter(
    (g) => g.date >= today && !state.decisions[g.id],
  );
  state.queue.pending = pending;
  const valid = [];
  for (const item of items) {
    const { artist, source, date, venue, city, country, url } = item;
    const a = state.artists.find((a) => a.name === artist);
    if (
      !a ||
      ![date, venue, city, url].every(
        (v) => typeof v === "string" && v.trim() && v.length <= 500,
      ) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      date < today ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      !URL.canParse(url) ||
      !/^https?:\/\//.test(url) ||
      new URL(url).username ||
      new URL(url).password
    ) {
      result.skipped++;
      continue;
    }
    const gig = {
      date,
      city,
      venue,
      country: typeof country === "string" ? country : "",
      url,
    };
    const id = identity(artist, gig);
    if (
      state.queue.aliases?.[id] &&
      a.gigs.some((g) => identity(artist, g) === state.queue.aliases[id])
    ) {
      result.known++;
      continue;
    }
    if (state.decisions[id] || pending.some((p) => p.id === id)) {
      result.skipped++;
      continue;
    }
    const report = { known: 0, hits: [] };
    compareListings(report, a, { url: source }, [gig]);
    if (report.known) {
      result.known++;
      continue;
    }
    const prior = valid.filter((v) => v.a === a);
    if (prior.some((v) => v.id === id)) {
      result.known++;
      continue;
    }
    const v = {
      a,
      gig,
      id,
      source,
      review:
        !!report.hits[0].related.length ||
        !gig.country.trim() ||
        !!item.uncertain,
    };
    for (const other of prior) {
      if (
        other.gig.date === date ||
        (other.gig.venue.toLowerCase() === venue.toLowerCase() &&
          Math.abs(Date.parse(date) - Date.parse(other.gig.date)) <= 345600000)
      ) {
        other.review = true;
        v.review = true;
      }
    }
    valid.push(v);
  }
  for (const { a, gig, source, id, review } of valid) {
    if (review) {
      pending.push({ ...gig, source, id, artist: a.name });
      result.review++;
    } else {
      a.gigs.push({ ...gig, added: Date.now() });
      result.published++;
    }
  }
  return result;
}
