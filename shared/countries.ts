export const countryCodes = new Map([
  ["nld", "NL"], ["the netherlands", "NL"], ["uk", "GB"], ["usa", "US"],
]);
for (const locale of ["en", "nl"]) {
  const regions = new Intl.DisplayNames(locale, { type: "region", fallback: "none" });
  for (let i = 0; i < 26 * 26; i++) {
    const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26);
    const name = regions.of(code);
    if (name) {
      countryCodes.set(name.toLowerCase(), code);
      countryCodes.set(code.toLowerCase(), code);
    }
  }
}

export function countryCode(value: string) {
  return countryCodes.get(value.trim().toLowerCase()) ?? value.trim();
}

