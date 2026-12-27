export type Gig = {
  date: string;
  venue: string;
  city: string;
  country: string;
  url: string;
  added: number;
};
export type PublicArtist = { name: string; gigs: Gig[] };
type Entry = { saved: number; artists: PublicArtist[] };

const key = "gig-tracker:dashboard:v1";
const lifetime = 15 * 60_000;

function read(): Entry | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const entry: Entry = JSON.parse(raw);
    if (!Number.isFinite(entry.saved) || entry.saved > Date.now()) return;
    if (!Array.isArray(entry.artists) || !entry.artists.every((a) =>
      typeof a.name === "string" && Array.isArray(a.gigs) && a.gigs.every((g) =>
        [g.date, g.city, g.country, g.venue, g.url].every((v) => typeof v === "string")
      )
    )) return;
    return entry;
  } catch {
    // Storage can be unavailable or contain an incomplete entry.
  }
}

export function cacheDashboard(artists: PublicArtist[]): Entry {
  const entry = {
    saved: Date.now(),
    artists: artists.map(({ name, gigs }) => ({ name, gigs })),
  };
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // A storage restriction must not turn a successful publish into an error.
  }
  return entry;
}

export function watchDashboard(
  load: () => Promise<PublicArtist[]>,
  show: (artists: PublicArtist[]) => void,
  message: (text: string) => void,
) {
  let current = read();
  let stopped = false;
  let loading = false;
  let timer: number | undefined;
  if (current) show(current.artists);

  async function refresh() {
    window.clearTimeout(timer);
    if (stopped || document.hidden) return;
    const cached = read();
    if (cached && (!current || cached.saved > current.saved)) {
      current = cached;
      show(current.artists);
      message("");
    }
    const remaining = current ? current.saved + lifetime - Date.now() : 0;
    if (remaining > 0) {
      timer = window.setTimeout(refresh, remaining);
      return;
    }
    if (loading) return;
    loading = true;
    const previous = current;
    try {
      const artists = await load();
      // Another tab may have published while the request was in flight.
      if (stopped || previous !== current) return;
      const latest = read();
      current = latest && latest.saved > (previous?.saved ?? 0)
        ? latest : cacheDashboard(artists);
      show(current.artists);
      message("");
      timer = window.setTimeout(refresh, lifetime);
    } catch {
      if (stopped || previous !== current) return;
      message(current ? "Showing saved gigs. Unable to refresh." : "Unable to load gigs. Retrying…");
      timer = window.setTimeout(refresh, 60_000);
    } finally {
      loading = false;
    }
  }

  function onStorage(event: StorageEvent) {
    if (event.key === key) void refresh();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  void refresh();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("online", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
