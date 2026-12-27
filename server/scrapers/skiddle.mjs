import { setTimeout as delay } from "node:timers/promises";
import { localDate } from "../../shared/publish.mjs";

export function parseEvents(events, id, today) {
  const gigs = [];
  const seen = new Set();
  for (const event of events) {
    if (Number(event.cancelled) || !event.date || event.date < today) continue;
    const artist = event.artists?.find((a) => String(a.artistid) === id);
    if (!artist) throw Error("Skiddle: unable to verify artist in lineup");
    const link = event.link;
    if (!/^https:\/\/(www\.)?skiddle\.com\//i.test(link) || !URL.canParse(link))
      throw Error("Skiddle: invalid event link");
    if (seen.has(link)) continue;
    seen.add(link);
    const festival = new URL(link).pathname.startsWith("/festivals/");
    const venue = (festival ? event.eventname : event.venue?.name) || event.eventname;
    if (!venue || !event.venue?.town) throw Error("Skiddle: missing venue or city");
    const end = event.enddate?.slice(0, 10);
    gigs.push({
      date: event.date,
      city: event.venue.town,
      country: event.venue.country || "",
      venue,
      url: link,
      performers: [artist.name],
      uncertain: festival && (!end || end !== event.date),
    });
  }
  return gigs;
}

export function skiddleClient(request = fetch, pause = delay) {
  const cache = new Map();
  let nextRequest = 0;
  let queue = Promise.resolve();

  async function search(id, key) {
    const today = localDate();
    const cached = cache.get(id);
    if (cached?.day === today && cached.until > Date.now()) return cached.result;
    const events = [];
    let total;
    do {
      const url = new URL("https://www.skiddle.com/api/v1/events/search/");
      url.search = new URLSearchParams({
        api_key: key, a: id, description: "1", minDate: today,
        limit: "100", offset: String(events.length),
      }).toString();
      if (nextRequest > Date.now()) await pause(nextRequest - Date.now());
      let response;
      try {
        response = await request(url, {
          headers: {
            Accept: "application/json",
            "User-Agent": "ArtistGigTracker/1.0 (+https://artist-gig-tracker.netlify.app/)",
          },
          redirect: "error", signal: AbortSignal.timeout(6000),
        });
      } catch {
        throw Error("Skiddle: request failed");
      } finally {
        nextRequest = Date.now() + 1000;
      }
      if (!response.ok) throw Error("Skiddle: HTTP " + response.status);
      const data = await response.json().catch(() => null);
      if (!data || Number(data.error) !== 0 || !Array.isArray(data.results))
        throw Error("Skiddle: invalid response or API key");
      total = Number(data.totalcount);
      if (!Number.isInteger(total) || total < 0 || total > 500 ||
          (!data.results.length && events.length < total))
        throw Error("Skiddle: unexpected result count");
      events.push(...data.results);
    } while (events.length < total);
    const result = {
      gigs: parseEvents(events, id, today), method: "Skiddle API", links: [], text: "",
    };
    cache.set(id, { result, day: today, until: Date.now() + 3600000 });
    return result;
  }

  return (id) => {
    const key = process.env.SKIDDLE_API_KEY?.trim();
    if (!key) throw Error("Skiddle: missing SKIDDLE_API_KEY");
    const result = queue.then(() => search(id, key));
    queue = result.catch(() => {});
    return result;
  };
}

export const skiddle = skiddleClient();
