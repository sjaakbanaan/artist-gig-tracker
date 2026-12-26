import type { EventData } from "./scan.ts";
import { manualOnly } from "./modes.mjs";

export type Proposal = EventData & {
  artist: string;
  source: string;
  id: string;
};
export type Run = {
  at: string;
  checked: number;
  added: number;
  published?: number;
  review?: number;
  issues: string[];
};
export type Queue = { pending: Proposal[]; runs: Run[] };
export type Decisions = Record<string, "accepted" | "ignored">;
export type Entry = { name: string; urls: string[]; known: string[][] };
const clean = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
export function identity(
  name: string,
  g: Pick<EventData, "date" | "city" | "venue">,
) {
  return [name, g.date, g.city, g.venue].map(clean).join("|");
}
export function mergeRun(
  queue: Queue,
  artists: Entry[],
  today: string,
  items: Omit<Proposal, "id">[],
  issues: string[],
  decisions: Decisions,
) {
  const pending = queue.pending.filter(
    (g) => g.date >= today && !decisions[g.id],
  );
  const ids = new Set(pending.map((g) => g.id));
  const start = pending.length;
  for (const item of items) {
    const { artist, source, date, venue, city, country, url } = item;
    const entry = artists.find(
      (a) => a.name === artist && a.urls.includes(source),
    );
    const link = new URL(url);
    const host = new URL(source).hostname.split(".").slice(-2).join(".");
    if (
      !entry ||
      !manualOnly(source) ||
      !manualOnly(url) ||
      link.protocol !== "https:" ||
      link.username ||
      link.password ||
      link.port ||
      (!link.hostname.endsWith("." + host) && link.hostname !== host) ||
      ![artist, source, date, venue, city, country, url].every(
        (v) => typeof v === "string" && v.trim() && v.length <= 500,
      ) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw Error("Invalid proposal or unlisted source");
    const id = identity(artist, item);
    if (
      date < today ||
      decisions[id] ||
      ids.has(id) ||
      entry.known.some(
        ([date, city, venue]) => identity(artist, { date, city, venue }) === id,
      )
    )
      continue;
    pending.push({ id, artist, source, date, venue, city, country, url });
    ids.add(id);
  }
  if (
    !Array.isArray(issues) ||
    issues.some((x) => typeof x !== "string" || x.length > 300)
  )
    throw Error("Invalid issues");
  const run = {
    at: new Date().toISOString(),
    checked: artists.reduce((sum, a) => sum + a.urls.length, 0),
    added: pending.length - start,
    issues,
  };
  return { pending, runs: [run, ...queue.runs].slice(0, 52) };
}
