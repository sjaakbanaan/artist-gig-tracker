import { modeFor, type Mode } from "./modes.mjs";
export type EventData = {
  date: string;
  venue: string;
  city: string;
  country: string;
  url: string;
};
type Source = { url: string; selector: string; mode?: Mode };
export type ScanArtist = { name: string; sources: Source[]; gigs: EventData[] };
export type ScanProgress = {
  total: number;
  checked: number;
  manual: number;
  logs: { artist: string; url: string; selector: string; message: string; failed: boolean }[];
};
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const genericWords = new Set([
  "the", "de", "het", "club", "festival", "hall", "arena", "stage",
  "live", "music", "room", "park", "theatre", "center", "centre",
]);

function venueWords(venue: string) {
  return new Set(
    venue.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length >= 3 && !genericWords.has(word)),
  );
}

export function matches(a: EventData, b: EventData) {
  if (a.date !== b.date || normalize(a.city) !== normalize(b.city)) return false;
  if (normalize(a.venue) === normalize(b.venue)) return true;

  const left = venueWords(a.venue);
  const right = venueWords(b.venue);
  const overlap = [...left].filter((word) => right.has(word));
  // A distinctive name can stand alone, but "Club" or a year cannot.
  return (
    overlap.some((word) => /\p{L}/u.test(word) && word !== normalize(a.city)) &&
    (overlap.length >= 2 || overlap.some((word) => word.length >= 4)) &&
    overlap.length >= Math.min(left.size, right.size) * 0.6
  );
}
// Different spellings, festival dates and multiple sets need a human decision.
export function related(a: EventData, b: EventData) {
  return a.date === b.date || (
    normalize(a.venue) === normalize(b.venue) &&
    Math.abs(Date.parse(a.date) - Date.parse(b.date)) <= 4 * 86400000
  );
}

export async function scan<T extends ScanArtist>(
  artists: T[],
  read: (
    source: T["sources"][number],
    artist: string,
  ) => Promise<{ gigs: EventData[]; links: unknown[]; method?: string }>,
  progress: (report: ScanProgress) => void = () => {},
) {
  const report: ScanProgress = {
    total: artists.reduce((sum, a) => sum + a.sources.length, 0),
    checked: 0,
    manual: 0,
    logs: [],
  };
  progress({ ...report, logs: [...report.logs] });
  for (const artist of artists) {
    for (const source of artist.sources) {
      const log = {
        artist: artist.name,
        url: source.url,
        selector: source.selector || "",
        message: "",
        failed: false,
      };
      if (modeFor(source) === "manual") {
        report.manual++;
        log.message = "Manual · skipped";
      } else
        try {
          const { gigs, links, method } = await read(source, artist.name);
          log.message =
            (method ? method + " · " : "") +
            gigs.length +
            " gigs · " +
            links.length +
            " links";
        } catch (error) {
          log.failed = true;
          log.message = error instanceof Error ? error.message : String(error);
        }
      report.logs.push(log);
      report.checked++;
      progress({ ...report, logs: [...report.logs] });
    }
  }
  return report;
}

export function retryArtists<T extends ScanArtist>(artists: T[], logs: ScanProgress["logs"]) {
  const failures = logs.filter((log) => log.failed);
  return artists.map((artist) => ({
    ...artist,
    sources: artist.sources.filter((source) => {
      if (modeFor(source) === "manual") return false;
      const matching = failures.filter((log) =>
        log.artist === artist.name && log.url === source.url);
      if (!matching.length) return false;
      // Use a corrected selector unless the same URL has several configurations.
      return artist.sources.filter((s) => s.url === source.url).length === 1 ||
        matching.some((log) => log.selector === (source.selector || ""));
    }),
  })).filter((artist) => artist.sources.length);
}
