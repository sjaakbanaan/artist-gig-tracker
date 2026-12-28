import { countryCode } from "./countries.ts";
import { identity } from "./review.ts";

type Seen = { id: string; date: string; added: number };
type Artist = { name: string; gigs: {
  city: string; venue: string; country: string; date: string; added: number;
}[] };

export function selectedCountries(raw?: string): string[] {
  return raw ? JSON.parse(raw).countries ?? ["NL"] : ["NL"];
}

// Only baseline previously published gigs. A new gig saved together with
// a country selection should still trigger a notification.
export function changeCountries(raw: string | undefined, countries: string[], artists: Artist[], today: string) {
  const state = raw ? JSON.parse(raw) : { seen: [], lease: null };
  const enabled = countries.filter((code) => !raw || !(state.countries ?? ["NL"]).includes(code));
  const seen: Seen[] = state.seen;
  const ids = new Set(seen.map((item) => item.id));
  for (const { name, gigs } of artists) {
    for (const gig of gigs) {
      if (gig.date < today || !enabled.includes(countryCode(gig.country))) continue;
      const id = identity(name, gig);
      if (ids.has(id)) continue;
      seen.push({ id, date: gig.date, added: gig.added });
      ids.add(id);
    }
  }
  return JSON.stringify({ ...state, countries });
}
