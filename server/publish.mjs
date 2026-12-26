import { compareListings, matches } from "../scan.ts";
import { identity } from "../review.ts";

export function localDate(now = new Date()) {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
}
export function listing(artist, source, gig) {
  return {
    ...gig,
    artist,
    source,
    uncertain: gig.uncertain || (gig.performers?.length &&
      !gig.performers.some((name) => name.toLowerCase() === artist.toLowerCase())),
  };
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
    if (state.decisions[id]) {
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
    const duplicate = prior.find((v) => v.id === id || matches(v.gig, gig));
    const reliable = !!gig.country.trim() && !item.uncertain;
    if (duplicate) {
      duplicate.confirmed ||= duplicate.id !== id;
      if (reliable && (!duplicate.reliable || venue.length < duplicate.gig.venue.length)) {
        Object.assign(duplicate, { gig, id, source, reliable });
      }
      result.known++;
      continue;
    }
    const v = {
      a,
      gig,
      id,
      source,
      reliable,
      confirmed: pending.some((p) =>
        p.artist === artist && p.id !== id && matches(p, gig)),
      review: !!report.hits[0].related.length || pending.some((p) =>
        p.artist === artist && p.date === date && !matches(p, gig)),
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
  for (const { a, gig, source, id, review, reliable, confirmed } of valid) {
    if (pending.some((p) => p.id === id) && (!confirmed || review || !reliable)) {
      result.skipped++;
      continue;
    }
    if (review || !reliable) {
      pending.push({ ...gig, source, id, artist: a.name });
      result.review++;
    } else {
      a.gigs.push({ ...gig, added: Date.now() });
      result.published++;
    }
  }
  state.queue.pending = pending.filter((p) =>
    !state.artists.find((a) => a.name === p.artist)?.gigs.some((g) => matches(g, p)),
  );
  return result;
}
