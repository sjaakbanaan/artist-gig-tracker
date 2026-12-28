import { useState } from "react";
import { countryCodes } from "../shared/countries";

const names = new Intl.DisplayNames("en", { type: "region" });
const options = [...new Set(countryCodes.values())]
  .filter((code) => !["EU", "EZ", "UN", "ZZ", "QO", "XA", "XB"].includes(code))
  .map((code) => ({ code, name: names.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function TelegramCountries({ selected, onChange }: {
  selected: string[];
  onChange: (countries: string[]) => void;
}) {
  const [query, search] = useState("");
  const matches = options.filter(({ name, code }) =>
    (name + " " + code).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <details className="my-4 rounded-lg border border-divider bg-row p-4">
      <summary className="cursor-pointer font-bold text-accent">
        Telegram alerts · {selected.join(", ") || "Off"}
      </summary>
      <p className="my-3 text-sm text-muted">
        Select countries for new gigs. Clear all to pause alerts. Use Save &amp; publish to apply.
      </p>
      <input type="search" aria-label="Search countries" placeholder="Search countries"
        className="w-full rounded-md border border-outline bg-control px-3 py-2 text-sm"
        value={query} onChange={(event) => search(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
      <div className="mt-3 grid max-h-60 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
        {matches.map(({ code, name }) => (
          <label key={code} className="flex cursor-pointer items-center gap-2 py-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent" checked={selected.includes(code)}
              onChange={(event) => onChange(event.target.checked
                ? [...selected, code].sort()
                : selected.filter((item) => item !== code))} />
            {name} ({code})
          </label>
        ))}
        {!matches.length && <p>No countries found.</p>}
      </div>
      <button type="button" className="mt-3 text-sm underline" onClick={() => onChange([])}>
        Clear all
      </button>
    </details>
  );
}
