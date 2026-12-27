import { createHash, timingSafeEqual } from "node:crypto";
import { entries } from "./entries.mjs";
import { localDate, publish } from "./publish.mjs";
import { mergeRun } from "../review.ts";

export class Invalid extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}
const digest = (s) => createHash("sha256").update(s).digest();
export function access(authorization, policy, now) {
  const token = /^Bearer ([\w-]{43})$/.exec(authorization || "")?.[1];
  if (!token) return null;
  const hash = digest(token);
  const day = localDate(now);
  const hour = Number(
    new Intl.DateTimeFormat("nl-NL", {
      timeZone: "Europe/Amsterdam",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (
    timingSafeEqual(hash, Buffer.from(policy.weekly, "hex")) &&
    new Date(day).getUTCDay() === 0 &&
    hour >= 9 &&
    hour < 12
  )
    return "weekly:" + day;
  if (
    timingSafeEqual(hash, Buffer.from(policy.trial, "hex")) &&
    now.getTime() < policy.until
  )
    return "trial:" + policy.until;
  return null;
}
export function manifest(artists, today, slot) {
  const sources = entries(artists, today).flatMap((a) =>
    a.urls.map((url) => ({ artist: a.name, url, known: a.known })),
  );
  return {
    today,
    run: digest(JSON.stringify([slot, today, sources])).toString("hex"),
    sources: sources.map((s, id) => ({ id, ...s })),
  };
}
export function submit(state, body, today, slot) {
  if (state.queue.runs.some((run) => run.slot === slot))
    throw new Invalid("Already submitted", 409);
  const { sources, run } = manifest(state.artists, today, slot);
  if (body?.run !== run) throw new Invalid("Reload artist list", 409);
  if (!Array.isArray(body.results) || body.results.length !== sources.length)
    throw new Invalid("Expected one result per source");
  const issues = [],
    items = [],
    seen = new Set(),
    details = [];
  for (const result of body.results) {
    const { id, status, gigs } = result || {};
    if (
      !Number.isInteger(id) ||
      !sources[id] ||
      seen.has(id) ||
      !["ok", "partial", "stale", "missing"].includes(status) ||
      !Array.isArray(gigs) ||
      gigs.length > 100
    )
      throw new Invalid("Invalid result");
    seen.add(id);
    const { artist, url: source } = sources[id];
    const domain = new URL(source).hostname;
    if (status !== "ok") issues.push(artist + " · " + domain + " · " + status);
    if (["stale", "missing"].includes(status) && gigs.length)
      throw new Invalid("Unconfirmed listing");
    details.push({ id, status, count: gigs.length });
    for (const g of gigs) {
      if (
        !g ||
        !/^https:\/\//.test(g.url) ||
        !URL.canParse(g.url) ||
        !/^([A-Z]{2})$/.test(g.country) ||
        !Number.isFinite(Date.parse(g.date)) ||
        g.date < today
      )
        throw new Invalid("Check URL, country and date for source " + id);
      const link = new URL(g.url);
      // Profile-based sources must use exactly the URL in the manifest.
      if (/^(www\.)?(liveonpulse|instagram)\.com$/.test(domain) && g.url !== source)
        throw new Invalid("Use the configured artist profile for " + id);
      const allowed = domain.endsWith("bandsintown.com")
        ? ["bandsintown.com", "www.bandsintown.com"]
        : ["ra.co", "www.ra.co"];
      if (
        g.url !== source &&
        (!allowed.includes(link.hostname) ||
          !(
            domain.endsWith("bandsintown.com")
              ? /^\/e\/\d+(?:-[^/]*)?\/?$/
              : /^\/events\/\d+\/?$/
          ).test(link.pathname) ||
          link.search ||
          link.hash)
      )
        throw new Invalid(
          "Use the configured source or an event link for source " + id,
        );
      items.push({
        artist,
        source,
        city: g.city,
        date: g.date,
        venue: g.venue,
        country: g.country,
        url: g.url,
      });
    }
  }
  let checked;
  try {
    checked = mergeRun(
      { pending: [], runs: [] },
      entries(state.artists, today),
      today,
      items,
      issues,
      state.decisions,
    );
  } catch {
    throw new Invalid("Invalid gig fields or source");
  }
  const summary = publish(state, checked.pending, today);
  const record = {
    ...checked.runs[0],
    ...summary,
    slot,
    details,
    received: items.length,
  };
  for (const a of state.artists)
    for (const s of a.sources) {
      const row = sources.find(
        (x) => x.artist === a.name && x.url === s.url.split(/[?#]/)[0],
      );
      if (!row || s.weekly === false) continue;
      s.lastChecked = record.at;
      const detail = details.find((d) => d.id === row.id);
      s.status = "Codex · " + detail.status + " · " + detail.count + " gigs";
      if (detail.status === "ok") s.lastSuccess = record.at;
    }
  state.queue.runs = [record, ...state.queue.runs].slice(0, 52);
  return {
    at: record.at,
    checked: sources.length,
    issues: issues.length,
    received: items.length,
    ...summary,
  };
}
