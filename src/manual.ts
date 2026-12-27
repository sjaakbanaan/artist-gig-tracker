import type { EventData } from "../shared/scan";

function parseDate(value: string) {
  const numeric = value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (numeric)
    value = [
      numeric[3],
      numeric[2].padStart(2, "0"),
      numeric[1].padStart(2, "0"),
    ].join("-");
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value);
    return Number.isFinite(+date) && date.toISOString().startsWith(value)
      ? value
      : null;
  }
  if (!/^(?:[a-z]{3,9} \d{1,2},?|\d{1,2} [a-z]{3,9}) \d{4}$/i.test(value))
    return null;
  const ms = Date.parse(value + " UTC");
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  return date.getUTCDate() === Number(value.match(/\d+/)?.[0])
    ? date.toISOString().slice(0, 10)
    : null;
}
export function parseAgenda(text: string, url: string) {
  const gigs: EventData[] = [],
    rejected: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let parts = line.split(/\s*[|;\t]\s*|\s+[-–—·]\s+/);
    if (
      parts.length === 1 &&
      parseDate(line) &&
      lines[i + 1] &&
      lines[i + 2] &&
      !parseDate(lines[i + 1]) &&
      !parseDate(lines[i + 2])
    ) {
      parts = [line, lines[i + 1], lines[i + 2]];
      if (parts[2].includes(",")) i += 2;
    }
    if (parts.length === 3 && parts[2].includes(",")) {
      const location = parts.pop()!.split(",");
      parts.push(location[0], location.at(-1)!);
    }
    const [raw, venue, city, country] = parts.map((s) => s.trim());
    const date = parseDate(raw);
    if (parts.length !== 4 || !date || !venue || !city || !country) {
      rejected.push(line);
      continue;
    }
    if (
      !gigs.some((g) => g.date === date && g.venue === venue && g.city === city)
    )
      gigs.push({ date, venue, city, country, url });
  }
  return { gigs, rejected };
}
