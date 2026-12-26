export function manualOnly(url) {
  try {
    return /(^|\.)(ra\.co|residentadvisor\.net|bandsintown\.com)\.?$/i.test(
      new URL(url).hostname,
    );
  } catch {
    return false;
  }
}
export function modeFor(source) {
  return manualOnly(source.url) ? "manual" : source.mode || "auto";
}
