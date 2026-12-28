import { countryCode } from "../shared/countries.ts";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { identity } from "../shared/review.ts";
import { localDate } from "../shared/publish.mjs";

function upcoming(artists, day, countries) {
  return artists.flatMap(({ name, gigs }) =>
    gigs.filter((gig) => gig.date >= day &&
      countries.includes(countryCode(gig.country ?? "")))
      .map((gig) => ({ ...gig, artist: name, id: identity(name, gig) })),
  );
}

export function claim(artists, previous, now, owner) {
  const day = localDate(new Date(now));
  const gigs = upcoming(artists, day, previous?.countries ?? ["NL"]);
  const state = previous ?? { seen: [], lease: null };
  if (state.lease?.until > now) return { state, result: [] };
  state.lease = null;
  state.seen = state.seen.filter((item) => item.date >= day);
  const ids = new Set(state.seen.map((item) => item.id));
  // A scan can assign the same timestamp to many gigs. Only a disappeared
  // listing can be the previous version of a correction.
  const currentIds = new Set(gigs.map((gig) => gig.id));
  const stamps = new Set(state.seen.filter((item) => !currentIds.has(item.id))
    .map((item) => item.added).filter(Boolean));
  const result = [];
  for (const gig of gigs) {
    if (ids.has(gig.id)) continue;
    ids.add(gig.id);
    // Initial setup and corrections of a previously announced gig are silent.
    if (!previous || (gig.added && stamps.has(gig.added))) {
      state.seen.push({ id: gig.id, date: gig.date, added: gig.added });
    } else result.push(gig);
  }
  if (result.length) state.lease = { owner, until: now + 120_000 };
  return { state, result: result.slice(0, 5) };
}

export function message(gig) {
  const date = new Date(gig.date + "T12:00:00Z").toLocaleDateString("nl-NL", {
    timeZone: "Europe/Amsterdam", dateStyle: "full",
  });
  const code = countryCode(gig.country);
  const flag = String.fromCodePoint(...[...code].map((letter) => 127397 + letter.charCodeAt(0)));
  const url = /^https:\/\//.test(gig.url) && URL.canParse(gig.url)
    ? gig.url : `https://artist-gig-tracker.netlify.app/#${code}`;
  return `${flag} Nieuwe gig · ${gig.artist}\n${date}\n${gig.venue} · ${gig.city}\n\n${url}`;
}

function sendTelegram(gig) {
  return sendText(message(gig));
}

export async function sendText(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) throw Error("Telegram is not configured");
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chat, text, link_preview_options: { is_disabled: true },
    }),
  });
  if (!response.ok || !(await response.json()).ok)
    throw Error("Telegram delivery failed");
}

export async function notify(db, send = sendTelegram) {
  const owner = randomUUID();
  const gigs = await db.telegram((artists, state) =>
    claim(artists, state, Date.now(), owner));
  if (!gigs.length) return 0;
  try {
    for (const [index, gig] of gigs.entries()) {
      if (index) await wait(1100);
      await send(gig);
      await db.telegram((_, state) => {
        if (state.lease?.owner !== owner) throw Error("Telegram lease expired");
        state.seen.push({ id: gig.id, date: gig.date, added: gig.added });
        return { state, result: true };
      });
    }
  } finally {
    await db.telegram((_, state) => {
      if (state.lease?.owner === owner) state.lease = null;
      return { state, result: true };
    });
  }
  return gigs.length;
}
