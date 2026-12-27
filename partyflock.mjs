export function partyflockArtist(url) {
  const page = new URL(url);
  return /^(www\.)?partyflock\.nl$/.test(page.hostname) &&
    /^\/artist\/\d+/.test(page.pathname);
}

export function sourceUrl(url) {
  if (!partyflockArtist(url)) return url;
  const page = new URL(url);
  for (const key of [...page.searchParams.keys()])
    if (/^utm_/i.test(key)) page.searchParams.delete(key);
  return page.href;
}

export function partyflockGigs($, root, url, today) {
  const gigs = [];
  const selector = 'tbody[itemprop="performerIn"][itemtype$="/Event"]';
  root.find(selector).add(root.filter(selector)).each((_, node) => {
    const row = $(node);
    const field = (name) =>
      row.find(`[itemprop="${name}"]`).first().attr("content")?.trim();
    if (/Cancelled|Postponed/i.test(field("eventStatus"))) return;
    const date = field("startDate")?.slice(0, 10);
    const city = field("addressLocality");
    const link = row.find('a[href^="/party/"], a:has(meta[itemprop="url"])').first();
    const name = link.find('[itemprop="name"]').first();
    const venue = name.attr("content")?.trim() || name.text().trim() ||
      link.text().trim() || row.find('[itemprop="location"] [itemprop="name"]').first()
      .attr("content")?.trim();
    const country = row.find('[itemprop="addressCountry"]');
    const href = field("url") || link.attr("href");
    if (!date || date < today || !city || !venue || !href || !URL.canParse(href, url)) return;
    const event = new URL(href, url);
    if (event.origin !== new URL(url).origin || !event.pathname.startsWith("/party/")) return;
    if (gigs.some((g) => g.url === event.href && g.date === date)) return;
    gigs.push({
      date, city, venue, url: event.href,
      country: country.find('[itemprop="alternateName"]').attr("content") ||
        country.find('[itemprop="name"]').attr("content") || country.attr("content") || "",
      uncertain: /verdeeld over alle dagen|spread over all days/i.test(row.find(".lineuprow").text()),
    });
  });
  return gigs;
}
