function normalizeLink(raw: string) {
  const value = raw.replace(/^http:\/\//i, "https://");
  try {
    const url = new URL(/^www\./i.test(value) ? "https://" + value : value);
    if (url.protocol === "https:" && !url.username && !url.password && url.hostname.includes("."))
      return url.href;
  } catch {
    // Invalid links should not prevent importing the rest of the list.
  }
}

export function sourceLinks(text: string, existing: string[] = []) {
  const seen = new Set(existing.map(normalizeLink));
  const links: string[] = [];
  const plain = text
    .replace(/\[[^\]\n]*\]\(((?:https?:\/\/|www\.)[^\s]+?)\)(?=[\s,.;]|$)/gi, " $1 ")
    .replace(/[,;](?=https?:\/\/|www\.)/gi, " ");
  for (const match of plain.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"'\[\]“”‘’]+/gi)) {
    let raw = match[0].replace(/[.,;:!?]+$/, "");
    while (raw.endsWith(")") && raw.split(")").length > raw.split("(").length)
      raw = raw.slice(0, -1);
    const link = normalizeLink(raw);
    if (link && !seen.has(link)) {
      seen.add(link);
      links.push(link);
    }
  }
  return links;
}
