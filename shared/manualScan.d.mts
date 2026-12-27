import type { ScanArtist as Artist, ScanProgress, EventData } from "./scan.ts";
import type { Queue, Decisions } from "./review.ts";

type Item = EventData & { artist: string; source: string };
export function collectManual(
  artists: Artist[],
  preview: (source: Artist["sources"][number]) => Promise<{ gigs: EventData[]; links: unknown[] }>,
  progress: (report: ScanProgress) => void,
): Promise<Item[]>;
export function publishManual<T extends Artist>(
  snapshot: string,
  items: Item[],
  queue: Queue,
  decisions: Decisions,
  today?: string,
  artistName?: string,
): {
  artists: T[];
  queue: Queue;
  decisions: Decisions;
  summary: { published: number; review: number; known: number; skipped: number };
  added: { artist: string; gig: EventData }[];
};
