export function manualOnly(url) {
  try {
    const page = new URL(url);
    if (/^(www\.)?instagram\.com$/i.test(page.hostname))
      return /^\/(?!p\/?$|reels?\/?$|stories\/?$|explore\/?$|accounts\/?$)[a-z0-9_][a-z0-9_.]{0,29}\/?$/i.test(page.pathname);
    if (/^(www\.)?liveonpulse\.com$/i.test(page.hostname))
      return /^\/artists\/[^/]+\/?$/.test(page.pathname);
    return /(^|\.)(ra\.co|residentadvisor\.net|bandsintown\.com)\.?$/i.test(
      page.hostname,
    );
  } catch {
    return false;
  }
}
export function modeFor(source) {
  return manualOnly(source.url) ? "manual" : source.mode || "auto";
}

export function skiddleArtistId(value) {
  if (!URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      !/^(www\.)?skiddle\.com$/.test(url.hostname)) return;
  return /^\/artists\/(?:[^/]+-)?(\d+)\/?$/i.exec(url.pathname)?.[1];
}
