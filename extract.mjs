import { partyflockArtist, partyflockGigs } from "./partyflock.mjs";
import { load } from "cheerio";
export function extract(
  html,
  url,
  selector = "",
  today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Amsterdam",
  }),
) {
  const $ = load(html),
    gigs = [],
    links = [];
  const root = selector ? $(selector) : $.root();
  if (!root.length) throw Error("Selector did not match");
  if (partyflockArtist(url))
    gigs.push(...partyflockGigs($, root, url, today));
  function walk(x) {
    if (!x || typeof x !== "object") return;
    const agency = x.date && x.link?.url && typeof x.location === "string";
    const date = (agency ? x.date : x.startDate)?.slice?.(0, 10);
    if (
      date >= today &&
      (agency || String(x["@type"]).includes("Event")) &&
      !x.eventStatus?.includes("Cancelled")
    ) {
      const a = x.location?.address;
      const [city, country] = agency
        ? x.location.split(", ")
        : [a?.addressLocality, a?.addressCountry];
      const venue = (x.location?.name || x.name || "").trim();
      const href = [x.link?.url, x.offers?.url, x.url, url].find((v) =>
        /^https?:\/\//.test(v),
      );
      if (city && venue)
        gigs.push({
          date,
          ...(x.performer
            ? {
                performers: [x.performer]
                  .flat()
                  .map((p) => p?.name || p)
                  .filter((n) => typeof n === "string"),
              }
            : {}),
          city,
          country: country || "",
          venue,
          url: href.split("?utm_")[0],
        });
    }
    Object.values(x).forEach(walk);
  }
  root
    .find('script[type="application/ld+json"],script#__NEXT_DATA__')
    .add(root.filter("script"))
    .each((_, s) => {
      try {
        walk(JSON.parse($(s).text()));
      } catch {}
    });
  if (/^(linktr.ee|link.me|www.imanu.net)$/.test(new URL(url).hostname))
    root.find("a[href]").each((_, a) => {
      let href = $(a).attr("href"),
        title = $(a).text().trim();
      if (
        !/ticket|tour dates|upcoming shows|songkick.com\/artists/i.test(
          title + " " + href,
        ) ||
        !href.startsWith("https://")
      )
        return;
      if (href.startsWith("https://www.google.com/url?"))
        href = new URL(href).searchParams.get("q");
      if (href?.startsWith("https://"))
        links.push({ title: title || "Tour", href });
    });
  root
    .find(".tour-item")
    .add(root.filter(".tour-item"))
    .each((_, el) => {
      const row = $(el);
      const raw = row.find(".tour-date").text().trim();
      const timestamp = Date.parse(raw + " UTC");
      if (!/\d{4}/.test(raw) || !Number.isFinite(timestamp)) return;
      const date = new Date(timestamp).toISOString().slice(0, 10);
      const parts = row
        .find(".city")
        .text()
        .split(",")
        .map((s) => s.trim());
      const label = row.find(".tour-venue").clone();
      label.find(".city").remove();
      const venue = label.text().trim();
      const href = row.find("a.tour-ticket").attr("href");
      if (
        date >= today &&
        venue &&
        parts[0] &&
        !gigs.some(
          (g) => g.date === date && g.venue === venue && g.city === parts[0],
        )
      )
        gigs.push({
          date,
          venue,
          city: parts[0],
          country: parts.length > 1 ? parts.at(-1) : "",
          url: /^https?:\/\//.test(href) ? href : url,
        });
    });
  root.find("script,style,noscript").remove();
  return {
    gigs,
    links,
    text: selector
      ? root.text().replace(/\s+/g, " ").trim().slice(0, 1200)
      : "",
  };
}
