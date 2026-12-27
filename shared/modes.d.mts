export type Mode = "manual" | "auto" | "html" | "browser";
export function manualOnly(url: string): boolean;
export function modeFor(source: { url: string; mode?: Mode }): Mode;
export function skiddleArtistId(value: string): string | undefined;
