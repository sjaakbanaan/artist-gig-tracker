import { modeFor, type Mode } from "./modes.mjs";
export type EventData = {
  date: string;
  venue: string;
  city: string;
  country: string;
  url: string;
};
type Source = { url: string; selector: string; mode?: Mode };
type Artist = { name: string; sources: Source[]; gigs: EventData[] };
export type Finding = {
  artist: Artist;
  gig: EventData;
  sources: string[];
  related: EventData[];
};
export type Report = {
  total: number;
  checked: number;
  known: number;
  manual: number;
  hits: Finding[];
  logs: { artist: string; url: string; message: string; failed: boolean }[];
};
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
function matches(a: EventData, b: EventData) {
  return (
    a.date === b.date &&
    normalize(a.city) === normalize(b.city) &&
    normalize(a.venue) === normalize(b.venue)
  );
}
export async function scan<T extends Artist>(
  artists: T[],
  read: (
    source: T["sources"][number],
  ) => Promise<{ gigs: EventData[]; links: unknown[]; method?: string }>,
  progress: (report: Report) => void = () => {},
) {
  const report: Report = {
    total: artists.reduce((sum, a) => sum + a.sources.length, 0),
    checked: 0,
    known: 0,
    manual: 0,
    hits: [],
    logs: [],
  };
  progress({ ...report });
  for (const artist of artists) {
    for (const source of artist.sources) {
      const log = {
        artist: artist.name,
        url: source.url,
        message: "",
        failed: false,
      };
      if (modeFor(source) === "manual") {
        report.manual++;
        log.message = "Manual · skipped";
      } else
        try {
          const { gigs, links, method } = await read(source);
          log.message =
            (method ? method + " · " : "") +
            gigs.length +
            " gigs · " +
            links.length +
            " links";
          for (const gig of gigs) {
            if (artist.gigs.some((g) => matches(g, gig))) {
              report.known++;
              continue;
            }
            const existing = report.hits.find(
              (h) => h.artist === artist && matches(h.gig, gig),
            );
            if (existing) {
              if (!existing.sources.includes(source.url))
                existing.sources.push(source.url);
              continue;
            }
            // Different spellings, festival start dates and multiple sets need a human decision.
            const related = [
              ...artist.gigs,
              ...report.hits
                .filter((h) => h.artist === artist)
                .map((h) => h.gig),
            ].filter(
              (g) =>
                g.date === gig.date ||
                (normalize(g.venue) === normalize(gig.venue) &&
                  Math.abs(Date.parse(g.date) - Date.parse(gig.date)) <=
                    4 * 86400000),
            );
            report.hits.push({ artist, gig, sources: [source.url], related });
          }
        } catch (error) {
          log.failed = true;
          log.message = error instanceof Error ? error.message : String(error);
        }
      report.logs.push(log);
      report.checked++;
      report.hits.sort((a, b) => a.gig.date.localeCompare(b.gig.date));
      progress({ ...report });
    }
  }
  return report;
}
