import { manualOnly } from "../shared/modes.mjs";
export function entries(artists, today) {
  return artists
    .map(({ name, sources, gigs }) => ({
      name,
      urls: [
        ...new Set(
          sources
            .filter((s) => s.weekly !== false && manualOnly(s.url))
            .map((s) => new URL(s.url))
            .filter((u) => u.protocol === "https:" && !u.port)
            .map((u) => u.origin + u.pathname),
        ),
      ],
      known: gigs
        .filter((g) => g.date >= today)
        .map((g) => [g.date, g.city, g.venue]),
    }))
    .filter((a) => a.urls.length);
}
