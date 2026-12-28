import { countryCode, countryCodes } from "../shared/countries";
import { changeCountries, selectedCountries } from "../shared/telegramSettings";
import { TelegramCountries } from "./TelegramCountries";
import { cacheDashboard, watchDashboard, type Gig, type PublicArtist } from "./dashboardCache";
import { sourceLinks } from "./sourceLinks";
import { identity, type Queue, type Decisions, type Proposal } from "../shared/review";
import { modeFor, manualOnly, skiddleArtistId, type Mode } from "../shared/modes.mjs";
import { parseAgenda } from "./manual";
import { retryArtists, type ScanProgress } from "../shared/scan";
import { collectManual, publishManual } from "../shared/manualScan.mjs";
import { useState, useEffect, useRef, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  sendPasswordResetEmail,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  runTransaction,
} from "firebase/firestore/lite";
import config from "../firebase/config.json";
import "./style.css";

type Source = {
  weekly?: boolean;
  lastChecked?: string;
  lastSuccess?: string;
  mode?: Mode;
  url: string;
  selector: string;
  status: string;
};
type Artist = { name: string; sources: Source[]; gigs: Gig[] };
type Result = {
  method?: string;
  links: { title: string; href: string }[];
  gigs: (Gig & { uncertain?: boolean })[];
  text: string;
};
const app = initializeApp(config),
  db = getFirestore(app),
  auth = getAuth(app);
const admin = location.pathname.startsWith("/admin");
const privateDoc = doc(db, "private/artists"),
  dashboard = doc(db, "public/dashboard");
async function load() {
  return JSON.parse(
    (await getDoc(admin ? privateDoc : dashboard)).data()!.json,
  ) as Artist[];
}
const today = new Date().toLocaleDateString("sv-SE", {
  timeZone: "Europe/Amsterdam",
});
const field =
  "max-w-full rounded-md border border-outline bg-control px-3.5 py-2.5 text-sm";
const button =
  field +
  " cursor-pointer hover:bg-accent hover:text-canvas disabled:opacity-50";
const primary =
  "cursor-pointer rounded-md bg-accent px-3.5 py-2.5 text-sm text-canvas hover:brightness-90 disabled:opacity-50";
const heading =
  "mt-[42px] mb-6 text-[clamp(54px,9vw,100px)] font-bold tracking-[-0.075em]";
const subheading =
  "mt-[35px] border-b py-3 font-mono text-sm font-bold tracking-[2px] uppercase text-accent";
const note = "my-3.5 text-sm text-muted";

function hashCountry() {
  const hash = location.hash.slice(1);
  return /^[a-z]{2}$/i.test(hash) ? countryCodes.get(hash.toLowerCase()) ?? "" : "";
}

function SkiddleCredit({ url }: { url: string }) {
  if (!/^https:\/\/(www\.)?skiddle\.com\//i.test(url)) return null;
  return (
    <img src="/skiddle.png" alt="Skiddle" title="Source: Skiddle"
      className="ml-2 inline-block h-5 w-auto align-middle" />
  );
}

function Board({ artists }: { artists: PublicArtist[] }) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
  const [filters, set] = useState(() => ["", hashCountry(), "", ""]);
  useEffect(() => {
    function syncCountry() {
      const country = hashCountry();
      set((current) => current.map((value, i) => i === 1 ? country : value));
    }
    window.addEventListener("hashchange", syncCountry);
    return () => window.removeEventListener("hashchange", syncCountry);
  }, []);

  function applyFilters(next: string[]) {
    set(next);
    if (filters[1] === next[1]) return;
    const url = new URL(location.href);
    url.hash = /^[A-Z]{2}$/.test(next[1]) ? next[1] : "";
    history.pushState(null, "", url);
  }
  const gigs = artists
    .flatMap((a) =>
      a.gigs.map((g) => ({ ...g, country: countryCode(g.country), artist: a.name, month: g.date.slice(0, 7) })),
    )
    .filter((g) => g.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const counts = new Map<string, number>();
  for (const { artist } of gigs) counts.set(artist, (counts.get(artist) ?? 0) + 1);
  const keys = ["artist", "country", "city", "month"] as const;
  const rows = gigs.filter((g) =>
    keys.every((k, i) => !filters[i] || g[k] === filters[i]),
  );
  return (
    <>
      <h1 className={heading}>
        Upcoming<span className="text-accent">.</span>
      </h1>
      <div className="flex flex-wrap gap-2">
        {keys.map((k, i) => (
          <select
            className={field + " w-[47%] cursor-pointer md:w-auto"}
            key={k}
            aria-label={k}
            value={filters[i]}
            onChange={(e) =>
              applyFilters(filters.map((v, j) => (i === j ? e.target.value : v)))
            }
          >
            <option value="">
              {["All artists", "All countries", "All cities", "All months"][i]}
            </option>
            {[
              ...new Set(
                i ? [...gigs.map((g) => g[k]), ...(i === 1 && filters[1] ? [filters[1]] : [])]
                  : artists.map((a) => a.name),
              ),
            ]
              .sort()
              .map((v) => (
                <option key={v} value={v}>
                  {k === "artist" ? `${v} (${counts.get(v) ?? 0})` : v}
                </option>
              ))}
          </select>
        ))}
        <button className={button} onClick={() => applyFilters(["", "", "", ""])}>
          Reset
        </button>
      </div>
      <p className={note}>
        {rows.length} upcoming gigs · {artists.length} artists tracked
      </p>
      {!rows.length && (
        <p className={note}>No upcoming gigs match these filters.</p>
      )}
      {rows.map((g, i) => {
        const d = new Date(g.date + "T12:00");
        const isNL = g.country === "NL";
        return (
          <Fragment key={i}>
            {rows[i - 1]?.month !== g.month && (
              <h2 className={subheading}>
                {d.toLocaleDateString("en-GB", {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
            )}
            <a
              data-local={isNL}
              className="data-[local=true]:bg-orange-400/10 data-[local=true]:hover:bg-orange-400/20 data-[local=true]:inset-shadow-[3px_0_0_var(--color-orange-400)] grid grid-cols-[24%_68%_8%] items-center gap-y-[5px] border-b border-divider py-[22px] text-detail wrap-anywhere hover:bg-row md:grid-cols-[12%_23%_36%_25%_4%] md:gap-0"
              target="_blank"
              rel="noreferrer"
              href={g.url}
            >
              <time className="pl-2 md:pl-3 font-mono text-sm">
                {d.toLocaleDateString("en-GB", {
                  weekday: "short",
                  day: "2-digit",
                })}
              </time>
              <strong className="text-[21px] text-white">
                {g.artist}{" "}
                {Date.now() - g.added < 604800000 && (
                  <small className="rounded-[3px] border px-1 py-0.5 align-middle font-mono text-[10px] text-accent">
                    NEW
                  </small>
                )}
              </strong>
              <div className="col-start-2 md:col-auto">{g.venue}<SkiddleCredit url={g.url} /></div>
              <div className="col-start-2 md:col-auto">
                {isNL ? (
                  <span className="font-semibold text-orange-300">
                    {g.city}{" "}
                    <span className="inline-block rounded bg-orange-400 px-1.5 py-0.5 align-middle font-mono text-xs font-bold text-canvas">
                      NL
                    </span>
                  </span>
                ) : (
                  <>
                    {g.city} · {g.country}
                  </>
                )}
              </div>
              <span className="col-start-3 row-start-1 text-accent md:col-auto md:row-auto">
                ↗
              </span>
            </a>
          </Fragment>
        );
      })}
    </>
  );
}
function Login() {
  const [msg, set] = useState("");
  return (
    <form
      className="grid gap-3 max-w-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget),
          email = String(form.get("email")),
          pw = String(form.get("password"));
        const mode = (e.nativeEvent as SubmitEvent).submitter?.id;
        try {
          if (mode === "reset") {
            await sendPasswordResetEmail(auth, email);
            return set("Check your email.");
          }
          const { user } = await signInWithEmailAndPassword(auth, email, pw);
          if (!user.emailVerified) {
            await sendEmailVerification(user);
            await signOut(auth);
            set(
              "Check your inbox and spam folder for a message from noreply@sjaak-gig-tracker.firebaseapp.com. Verify your address, then sign in again.",
            );
          }
        } catch (e) {
          set(String(e));
        }
      }}
    >
      <h1 className={heading}>
        Admin<span className="text-accent">.</span>
      </h1>
      <input
        className={field}
        name="email"
        placeholder="Email"
        type="email"
        required
      />
      <input
        className={field}
        name="password"
        placeholder="Password"
        type="password"
        minLength={10}
      />
      <button className={primary}>Sign in</button>
      <button className={button} id="reset">
        Reset password
      </button>
      <p className={note}>{msg}</p>
    </form>
  );
}
function ManualImport({
  artist,
  source,
  update,
}: {
  artist: Artist;
  source: Source;
  update: () => void;
}) {
  const [text, setText] = useState("");
  const { gigs, rejected } = parseAgenda(text, source.url);
  const valid = /^https:\/\//.test(source.url);
  return (
    <div className="mt-3 rounded-md border border-divider p-3">
      <p className={note}>
        Paste one show per line. Use date | venue | city | country, or three
        lines with date, venue and city, country. Include the year.
      </p>
      <textarea
        aria-label="Paste agenda"
        className={field + " w-full"}
        rows={3}
        placeholder="16 Jan 2027 | Paradiso | Amsterdam | NL"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {rejected.length > 0 && (
        <p className="text-orange-300">
          Unrecognized lines · {rejected.join(" / ")}
        </p>
      )}
      {gigs.map((g) => {
        const known = artist.gigs.some(
          (x) => x.date === g.date && x.city === g.city && x.venue === g.venue,
        );
        return (
          <div
            key={JSON.stringify(g)}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            {g.date} · {g.venue} · {g.city}, {g.country}
            <button
              type="button"
              className={button}
              disabled={!valid || known || g.date < today}
              onClick={() => {
                artist.gigs.push({ ...g, added: Date.now() });
                update();
              }}
            >
              {known
                ? "Already added"
                : g.date < today
                  ? "Past"
                  : "+ Add to draft"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
const manualDoc = doc(db, "private/manual");
type ScanSummary = Pick<ReturnType<typeof publishManual<Artist>>, "summary" | "added">;
type SavedScan = {
  at: string;
  name: string;
  progress: ScanProgress;
  publication: ScanSummary;
};
const queueDoc = doc(db, "private/codex");
const decisionsDoc = doc(db, "private/codexDecisions");
function ReviewRow({
  proposal,
  artist,
  decide,
}: {
  proposal: Proposal;
  artist: Artist;
  decide: (state: "accepted" | "ignored") => void;
}) {
  const [edit, toggle] = useState(false);
  const [draft, setDraft] = useState({
    venue: proposal.venue,
    city: proposal.city,
    date: proposal.date,
    country: proposal.country,
    url: proposal.url,
  });
  const sameDay = artist.gigs.filter((g) => g.date === draft.date);
  const duplicate = sameDay.some(
    (g) => identity(artist.name, g) === identity(artist.name, draft),
  );
  const valid =
    Object.values(draft).every((v) => v.trim()) &&
    draft.date >= today &&
    /^https:\/\//.test(draft.url) &&
    URL.canParse(draft.url);
  return (
    <article className="border-t border-divider py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <strong>{proposal.artist}</strong> · {draft.date} · {draft.venue} ·{" "}
          {draft.city}, {draft.country}
          <a
            className="ml-2 text-accent"
            target="_blank"
            rel="noreferrer"
            href={proposal.url}
          >
            {new URL(proposal.url).hostname}<SkiddleCredit url={proposal.url} /> ↗
          </a>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className={primary}
            type="button"
            disabled={!valid || duplicate}
            onClick={() => {
              artist.gigs.push({ ...draft, added: Date.now() });
              decide("accepted");
            }}
          >
            Accept
          </button>
          <button
            className={button}
            type="button"
            onClick={() => toggle(!edit)}
          >
            {edit ? "Done" : "Edit"}
          </button>
          <button
            className={button}
            type="button"
            onClick={() => decide("ignored")}
          >
            Ignore
          </button>
        </div>
      </div>
      {edit && (
        <div className="flex flex-wrap gap-2 py-2">
          {(Object.keys(draft) as (keyof typeof draft)[]).map((k) => (
            <label key={k} className="grid gap-1 text-sm capitalize">
              {k}
              <input
                className={field}
                type={k === "date" ? "date" : "text"}
                value={draft[k]}
                onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      {!valid && (
        <p className="text-orange-300">
          Check all fields, date and HTTPS link.
        </p>
      )}
      {sameDay.map((g, i) => (
        <div className="text-orange-300" key={i}>
          Already scheduled · {g.venue} · {g.city}
        </div>
      ))}
    </article>
  );
}
const dailyDoc = doc(db, "private/daily");

function Editor({ initial }: { initial: Artist[] }) {
  const [pasteTargets] = useState(() => new WeakSet<Artist>());
  const focusArtist = useRef<number | null>(null);
  const [artists, set] = useState(initial),
    [msg, status] = useState(""),
    [busy, lock] = useState(false);
  const [snapshot, remember] = useState(() => JSON.stringify(initial));
  const [history, showHistory] = useState<
    {
      at: string;
      checked: number;
      issues: string[];
      published: number;
      review: number;
    }[]
  >([]);
  const [queue, setQueue] = useState<Queue>();
  const [fail, setFail] = useState(false);
  const [decisions, choose] = useState<Decisions>({});
  const [changed, dirty] = useState(false);
  const [savedCountries, setSavedCountries] = useState<string[]>();
  const [countries, setCountries] = useState<string[]>();
  const countriesChanged = countries?.join() !== savedCountries?.join();
  const hasChanges = countriesChanged || changed || JSON.stringify(artists) !== snapshot;
  const revision = useRef(0);
  const [report, setReport] = useState<ScanProgress>();
  const [completed, setCompleted] = useState<SavedScan>();
  const [scanName, setScanName] = useState("");
  const [scanError, setScanError] = useState("");
  const [onlyFailed, filterFailed] = useState(false);
  const sourceResults = useRef<HTMLDetailsElement>(null);
  const publication = completed?.publication;
  const failed = report?.logs.filter((log) => log.failed) ?? [];
  const visibleLogs = onlyFailed ? failed : [
    ...failed, ...(report?.logs.filter((log) => !log.failed) ?? []),
  ];
  function displayScan(saved: SavedScan) {
    setCompleted(saved);
    setReport(saved.progress);
    setScanName(saved.name);
    setScanError("");
    filterFailed(false);
  }
  async function refresh() {
    const version = ++revision.current;
    setFail(false);
    try {
      const [q, d, h, manual] = await Promise.all([
        getDoc(queueDoc),
        getDoc(decisionsDoc),
        getDoc(dailyDoc),
        getDoc(manualDoc),
      ]);
      if (version !== revision.current) return;
      if (manual.exists()) displayScan(JSON.parse(manual.data().json));
      const selected = selectedCountries(h.data()?.telegram);
      setSavedCountries((previous) => previous ?? selected);
      setCountries((previous) => previous ?? selected);
      showHistory(JSON.parse(h.data()?.json ?? "[]"));
      setQueue(
        q.exists() ? JSON.parse(q.data().json) : { pending: [], runs: [] },
      );
      choose(d.exists() ? JSON.parse(d.data().json) : {});
    } catch {
      setFail(true);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  const pending =
    queue?.pending.filter(
      (p) =>
        !decisions[p.id] &&
        p.date >= today &&
        artists.some(
          (a) =>
            a.name === p.artist &&
            !a.gigs.some((g) => identity(a.name, g) === p.id),
        ),
    ) || [];
  const [results, show] = useState<Record<string, Result>>({});
  function update() {
    set([...artists]);
    status("Unsaved changes");
  }
  async function save() {
    if (busy || !hasChanges) return;
    lock(true);
    try {
      const actions = { ...decisions };
      // Keep corrected or removed listings from being restored by the next run.
      for (const previous of JSON.parse(snapshot) as Artist[]) {
        const artist = artists.find((a) => a.name === previous.name);
        if (!artist) continue;
        for (const g of previous.gigs) {
          const id = identity(previous.name, g);
          if (
            !artist.gigs.some(
              (current) => identity(artist.name, current) === id,
            )
          )
            actions[id] = "ignored";
        }
      }
      await runTransaction(db, async (batch) => {
        const latest = await batch.get(privateDoc);
        if (latest.data()?.json !== snapshot)
          throw Error(
            "A newer scan or edit was saved. Reload before editing again.",
          );
        if (countriesChanged && countries) {
          const ledger = (await batch.get(dailyDoc)).data()?.telegram;
          if (selectedCountries(ledger).join() !== savedCountries?.join())
            throw Error("Telegram settings changed. Reload before saving.");
          const telegram = changeCountries(ledger, countries, JSON.parse(snapshot), today);
          batch.set(dailyDoc, { telegram }, { merge: true });
        }
        batch.set(privateDoc, { json: JSON.stringify(artists) });
        batch.set(dashboard, {
          json: JSON.stringify(
            artists.map(({ name, gigs }) => ({ name, gigs })),
          ),
        });
        if (
          changed ||
          Object.keys(actions).length > Object.keys(decisions).length
        )
          batch.set(decisionsDoc, { json: JSON.stringify(actions) });
      });
      cacheDashboard(artists);
      choose(actions);
      artists.forEach((artist) => pasteTargets.delete(artist));
      remember(JSON.stringify(artists));
      setSavedCountries(countries);
      dirty(false);
      status("Saved");
    } catch (e) {
      status(String(e));
    } finally {
      lock(false);
    }
  }
  async function preview(
    s: Pick<Source, "url" | "selector" | "mode">,
  ): Promise<Result> {
    const res = await fetch("/.netlify/functions/preview", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (await auth.currentUser!.getIdToken()),
      },
      body: JSON.stringify(s),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    return data;
  }
  const scanPanel = useRef<HTMLElement>(null);
  async function syncArtists(selected?: Artist, retry = false) {
    if (hasChanges) {
      status("Save & publish your changes before scanning.");
      return;
    }
    const targets = retry ? retryArtists(artists, failed) : selected ? [selected] : artists;
    if (!targets.length) {
      status("No failed sources are still available to retry.");
      return;
    }
    revision.current++;
    const name = retry ? "Retry failed" : selected?.name ?? "All artists";
    setScanName(name);
    setCompleted(undefined);
    filterFailed(false);
    if (sourceResults.current) sourceResults.current.open = false;
    setScanError("");
    status("");
    lock(true);
    try {
      let progress: ScanProgress = { total: 0, checked: 0, manual: 0, logs: [] };
      const items = await collectManual(targets, preview, (value) => {
        progress = value;
        setReport(progress);
      });
      const result = await runTransaction(db, async (batch) => {
        const [latest, q, d] = await Promise.all([
          batch.get(privateDoc), batch.get(queueDoc), batch.get(decisionsDoc),
        ]);
        if (latest.data()?.json !== snapshot)
          throw Error("Artists changed during the scan. Reload and scan again.");
        const next = publishManual<Artist>(
          snapshot, items,
          q.exists() ? JSON.parse(q.data().json) : { pending: [], runs: [] },
          d.exists() ? JSON.parse(d.data().json) : {},
          undefined,
          selected?.name,
        );
        if (next.summary.published) {
          batch.set(privateDoc, { json: JSON.stringify(next.artists) });
          batch.set(dashboard, {
            json: JSON.stringify(next.artists.map(({ name, gigs }) => ({ name, gigs }))),
          });
        }
        const queueJson = JSON.stringify(next.queue);
        if (next.summary.review || (q.exists() && q.data().json !== queueJson))
          batch.set(queueDoc, { json: queueJson });
        const saved: SavedScan = {
          at: new Date().toISOString(),
          name,
          progress,
          publication: { summary: next.summary, added: next.added },
        };
        batch.set(manualDoc, { json: JSON.stringify(saved) });
        return { ...next, saved };
      });
      if (result.summary.published) cacheDashboard(result.artists);
      set(result.artists);
      remember(JSON.stringify(result.artists));
      setQueue(result.queue);
      setFail(false);
      choose(result.decisions);
      displayScan(result.saved);
      status(`${result.summary.published} published · ${result.summary.review} for review`);
    } catch (error) {
      setScanError(String(error));
      status("Scan failed. Check the scan report.");
    } finally {
      lock(false);
    }
  }
  async function test(s: Source) {
    lock(true);
    try {
      const data = await preview(s);
      s.status =
        (data.method ? data.method + " · " : "") +
        data.gigs.length +
        " gigs · " +
        data.links.length +
        " links";
      show({
        ...results,
        [JSON.stringify([s.url, s.selector, modeFor(s)])]: data,
      });
    } catch (e) {
      s.status = String(e);
      show({});
    } finally {
      update();
      lock(false);
    }
  }
  return (
    <>
      <h1 className={heading}>
        Artists<span className="text-accent">.</span>
      </h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={busy}>
          <div className="sticky top-0 bg-black py-3 flex flex-wrap gap-2 items-center">
            <button
              className={button}
              type="button"
              onClick={() => {
                const blank = artists.findIndex((artist) => !artist.name.trim());
                focusArtist.current = blank < 0 ? artists.length : blank;
                if (blank < 0) {
                  const artist = { name: "", sources: [], gigs: [] };
                  pasteTargets.add(artist);
                  artists.push(artist);
                }
                update();
              }}
            >
              + Artist
            </button>
            <button
              className={primary + " disabled:cursor-not-allowed"}
              disabled={!hasChanges}
            >
              Save & publish
            </button>
            <button type="button" className={button} onClick={() => syncArtists()}>
              Scan all artists
            </button>
            {busy ? "Working…" : !hasChanges && msg === "Unsaved changes" ? "" : msg}
          </div>
          {countries && (
            <TelegramCountries selected={countries} onChange={(next) => {
              setCountries(next);
              status("Unsaved changes");
            }} />
          )}
          <section className="my-4 rounded-lg border border-divider bg-row p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-accent">
                Pending gigs {queue && "(" + pending.length + ")"}
              </strong>
              <button
                className={button}
                type="button"
                disabled={changed || busy}
                onClick={refresh}
              >
                Refresh
              </button>
            </div>
            {fail ? (
              <p role="alert">Could not load scan results. Try refresh.</p>
            ) : !queue ? (
              <p>Loading…</p>
            ) : (
              <>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {(
                    [
                      ["Daily · 06:00", history],
                      ["Codex · Sunday 10:00", queue.runs],
                    ] as const
                  ).map(([label, runs]) => (
                    <details
                      key={label}
                      className="rounded border border-divider p-3"
                    >
                      <summary className="cursor-pointer text-sm">
                        {label}
                        <div className="mt-2 text-muted">
                          {runs[0]
                            ? new Date(runs[0].at).toLocaleString("en-GB", {
                                timeZone: "Europe/Amsterdam",
                              }) +
                              " · " +
                              runs[0].issues.length +
                              " issues"
                            : "No runs yet"}
                        </div>
                      </summary>
                      {runs.map((r) => (
                        <div
                          key={r.at}
                          className="border-t border-divider py-2 text-sm"
                        >
                          {new Date(r.at).toLocaleString("en-GB", {
                            timeZone: "Europe/Amsterdam",
                          })}{" "}
                          · {r.checked} sources · {r.published ?? 0} published ·{" "}
                          {r.review ?? ("added" in r ? r.added : 0)} for review
                          {r.issues.map((v, i) => (
                            <p key={i} className="text-orange-300">
                              {v}
                            </p>
                          ))}
                        </div>
                      ))}
                    </details>
                  ))}
                </div>
                <p className={note}>
                  Clear matches publish automatically. Times are in Amsterdam
                  time.
                </p>
                <p className={note}>
                  Accept adds a gig to your draft. Save & publish applies your
                  choices, including ignored gigs.
                </p>
                {pending.map((p) => (
                  <ReviewRow
                    key={p.id}
                    proposal={p}
                    artist={artists.find((a) => a.name === p.artist)!}
                    decide={(state) => {
                      choose({ ...decisions, [p.id]: state });
                      dirty(true);
                      update();
                    }}
                  />
                ))}
              </>
            )}
          </section>
          {report && (
            <section ref={scanPanel} className="scroll-mt-40 my-4 rounded-lg border border-divider bg-row p-4">
              <div
                aria-live="polite"
                className="flex flex-wrap justify-between gap-2"
              >
                <strong>
                  {scanName && scanName + " · "}
                  {scanError ? "Scan failed" : publication ? "Scan complete" : report.checked === report.total
                    ? "Publishing…"
                    : "Scanning…"}{" "}
                  · {report.checked}/{report.total} sources
                </strong>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="text-muted">{report.manual} manual or weekly skipped</span>
                  {failed.length ? (
                    <>
                      <button
                        type="button"
                        className="cursor-pointer text-orange-300 underline underline-offset-4"
                        onClick={() => {
                          filterFailed(true);
                          if (sourceResults.current) {
                            sourceResults.current.open = true;
                            sourceResults.current.scrollIntoView();
                          }
                        }}
                      >
                        {failed.length} failed
                      </button>
                      <button type="button" className={button} onClick={() => syncArtists(undefined, true)}>
                        Retry failed
                      </button>
                    </>
                  ) : <span>0 failed</span>}
                </div>
              </div>
              {completed && (
                <p className="text-sm text-muted">
                  Last manual scan · {new Date(completed.at).toLocaleString("en-GB", {
                    timeZone: "Europe/Amsterdam",
                  })} (Amsterdam)
                </p>
              )}
              <progress
                className="w-full accent-accent"
                value={report.checked}
                max={report.total || 1}
              />
              {scanError && <p role="alert">{scanError}</p>}
              {publication && (
                <>
                  <p className={note}>
                    {publication.summary.published} published ·{" "}
                    {publication.summary.review} sent for review ·{" "}
                    {publication.summary.known} known ·{" "}
                    {publication.summary.skipped} other listings skipped
                  </p>
                  {publication.added.map(({ artist, gig }) => (
                    <a
                      key={identity(artist, gig)}
                      className="block border-b border-divider py-3 hover:text-accent"
                      href={gig.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {gig.date} · <strong>{artist}</strong> · {gig.venue} ·{" "}
                      {gig.city}, {gig.country}<SkiddleCredit url={gig.url} /> ↗
                    </a>
                  ))}
                </>
              )}
              <details ref={sourceResults} className="scroll-mt-40">
                <summary className="cursor-pointer py-3">
                  {onlyFailed ? "Failed sources" : "Source results"} ({visibleLogs.length})
                </summary>
                {onlyFailed && (
                  <button type="button" className={button} onClick={() => filterFailed(false)}>
                    Show all sources
                  </button>
                )}
                {visibleLogs.map((l, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap justify-between gap-2 border-t border-divider py-2 text-sm"
                  >
                    <a
                      className="wrap-anywhere"
                      href={/^https:\/\//.test(l.url) ? l.url : undefined}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {l.artist} · {l.url}
                    </a>
                    <span
                      className={"wrap-anywhere " + (l.failed ? "text-orange-300" : "text-muted")}
                    >
                      {l.message}
                    </span>
                  </div>
                ))}
              </details>
            </section>
          )}
          {artists.map((a, i) => (
            <details className="py-2.5" key={i}>
              <summary className="cursor-pointer border-b border-divider py-[22px] text-[21px] text-white">
                {a.name || "New artist"} · {a.sources.length} sources ·{" "}
                {a.gigs.length} gigs
              </summary>
              <input
                className={field}
                required
                placeholder="Artist name"
                ref={(input) => {
                  if (!input || focusArtist.current !== i) return;
                  focusArtist.current = null;
                  input.closest("details")!.open = true;
                  input.focus({ preventScroll: true });
                  input.scrollIntoView({ block: "center" });
                }}
                value={a.name}
                onChange={(e) => {
                  a.name = e.target.value;
                  update();
                }}
              />
              <button
                className={primary}
                type="button"
                disabled={!a.sources.some((s) => modeFor(s) !== "manual")}
                onClick={() => {
                  void syncArtists(a);
                  requestAnimationFrame(() => scanPanel.current?.scrollIntoView());
                }}
              >
                Sync artist
              </button>{" "}
              <button
                className={button}
                type="button"
                onClick={() => {
                  if (confirm("Remove artist and gigs?")) {
                    artists.splice(i, 1);
                    update();
                  }
                }}
              >
                Delete artist
              </button>
              <h2 className={subheading}>Sources</h2>
              {pasteTargets.has(a) && (
                <label className="my-4 block text-sm">
                  Paste multiple links
                  <textarea
                    className={field + " mt-2 block w-full"}
                    rows={3}
                    placeholder="Paste text, a comma-separated list or one URL per line"
                    onPaste={(e) => {
                      e.preventDefault();
                      const urls = sourceLinks(
                        e.clipboardData.getData("text/plain"),
                        a.sources.map((source) => source.url),
                      );
                      if (!urls.length) {
                        status("No new links found. Paste URLs starting with https:// or www.");
                        return;
                      }
                      for (const url of urls) {
                        const empty = a.sources.find((source) => !source.url.trim());
                        if (empty) empty.url = url;
                        else a.sources.push({ url, selector: "", status: "Untested" });
                      }
                      pasteTargets.delete(a);
                      update();
                      status(`${urls.length} new source(s) · Unsaved changes`);
                    }}
                  />
                </label>
              )}
              {a.sources.map((s, j) => {
                const skiddle = skiddleArtistId(s.url);
                const weekly = manualOnly(s.url) && s.weekly !== false;
                const manual = modeFor(s) === "manual";
                const r =
                  results[JSON.stringify([s.url, s.selector, modeFor(s)])];
                return (
                  <section key={j} className="py-2.5">
                    <div className="flex flex-wrap gap-2">
                      <select
                        className={field}
                        aria-label="Source mode"
                        value={weekly ? "codex" : skiddle && !manual ? "auto" : modeFor(s)}
                        onChange={(e) => {
                          if (manualOnly(s.url)) {
                            s.weekly = e.target.value === "codex";
                            s.mode = "manual";
                          } else s.mode = e.target.value as Mode;
                          s.status = "Untested";
                          update();
                        }}
                      >
                        {manualOnly(s.url) ? (
                          <option value="codex">Codex · weekly</option>
                        ) : skiddle ? (
                          <option value="auto">Skiddle API</option>
                        ) : (
                          <>
                            {" "}
                            <option value="auto">Auto</option>
                            <option value="html">HTML</option>
                            <option value="browser">Browser</option>
                          </>
                        )}
                        <option value="manual">Manual</option>
                      </select>
                      <div className="flex min-w-0 grow basis-60 items-center gap-2">
                        <input
                          className={field + " min-w-0 flex-1"}
                          required
                          pattern="https://.+"
                          placeholder="https://…"
                          value={s.url}
                          onChange={(e) => {
                            s.url = e.target.value;
                            s.status = "Untested";
                            update();
                          }}
                        />
                        {s.url.startsWith("https://") && URL.canParse(s.url) && (
                          <a
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open source: ${s.url}`}
                            title="Open source"
                            className="grid size-10 place-items-center text-xl text-accent hover:text-white"
                          >
                            ↗
                          </a>
                        )}
                      </div>
                      {!manual && !skiddle && (
                        <input
                          className={field}
                          placeholder="CSS selector (optional)"
                          value={s.selector ?? ""}
                          onChange={(e) => {
                            s.selector = e.target.value;
                            s.status = "Untested";
                            update();
                          }}
                        />
                      )}
                      {!manual && (
                        <button
                          className={button}
                          type="button"
                          onClick={() => test(s)}
                        >
                          Preview
                        </button>
                      )}
                      <button
                        className={button}
                        type="button"
                        onClick={() => {
                          a.sources.splice(j, 1);
                          update();
                        }}
                      >
                        Remove
                      </button>
                    </div>
                    {manual && !weekly && (
                      <ManualImport
                        key={s.url}
                        artist={a}
                        source={s}
                        update={update}
                      />
                    )}
                    {!manual && (
                      <p className={note}>
                        {s.status}{" "}
                        {s.lastSuccess &&
                          " · Last success " +
                            new Date(s.lastSuccess).toLocaleString("en-GB")}
                      </p>
                    )}
                    {r && (
                      <>
                        {r.text}
                        {r.links.map((l) => (
                          <p className={note} key={l.href}>
                            <a
                              className="text-accent"
                              href={l.href}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {l.title} ↗
                            </a>
                          </p>
                        ))}
                        {r.gigs.map((g, n) => (
                          <div key={n}>
                            {g.date} · {g.city} · {g.venue}{" "}
                            {skiddle && (
                              <a href={g.url} target="_blank" rel="noreferrer">
                                <SkiddleCredit url={g.url} /> ↗{" "}
                              </a>
                            )}
                            {g.uncertain && " · Check festival date "}
                            <button
                              className={button}
                              type="button"
                              disabled={a.gigs.some(
                                (x) => x.date === g.date && x.venue === g.venue,
                              )}
                              onClick={() => {
                                a.gigs.push({ ...g, added: Date.now() });
                                update();
                              }}
                            >
                              + Import
                            </button>
                          </div>
                        ))}
                      </>
                    )}
                  </section>
                );
              })}
              <button
                className={button}
                type="button"
                onClick={() => {
                  a.sources.push({ url: "", selector: "", status: "Untested" });
                  update();
                }}
              >
                + Source
              </button>
              <h2 className={subheading}>Gigs</h2>
              {a.gigs.map((g, j) => (
                <section key={j} className="flex flex-wrap gap-1 py-2.5">
                  {(["date", "venue", "city", "country", "url"] as const).map(
                    (k) => (
                      <input
                        className={field}
                        key={k}
                        required
                        aria-label={k}
                        placeholder={k}
                        type={
                          k === "date" ? "date" : k === "url" ? "url" : "text"
                        }
                        pattern={k === "url" ? "https?://.+" : undefined}
                        size={k === "country" ? 4 : 14}
                        value={g[k]}
                        onChange={(e) => {
                          g[k] = e.target.value;
                          update();
                        }}
                      />
                    ),
                  )}
                  <button
                    className={button}
                    type="button"
                    onClick={() => {
                      a.gigs.splice(j, 1);
                      update();
                    }}
                  >
                    Remove
                  </button>
                </section>
              ))}
              <button
                className={button}
                type="button"
                onClick={() => {
                  a.gigs.push({
                    date: "",
                    venue: "",
                    city: "",
                    country: "",
                    url: "",
                    added: Date.now(),
                  });
                  update();
                }}
              >
                + Gig
              </button>
            </details>
          ))}
        </fieldset>
      </form>
    </>
  );
}
function App() {
  const [signedIn, setSignedIn] = useState(false);
  const [data, set] = useState<Artist[]>(),
    [publicData, setPublicData] = useState<PublicArtist[]>(),
    [msg, status] = useState("Loading…");
  useEffect(() => {
    if (!admin) return watchDashboard(load, setPublicData, status);
  }, []);
  useEffect(() => {
    const read = () =>
      load()
        .then(set)
        .catch(() => status("Unable to load. Check your account permissions."));
    return onAuthStateChanged(auth, (u) => {
      setSignedIn(Boolean(u));
      if (!admin) return;
      if (u?.emailVerified) void read();
      else {
        set(undefined);
        status("");
      }
    });
  }, []);
  return (
    <main className="mx-auto w-[92%] max-w-[1040px] pb-[90px]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-4 font-mono text-sm font-bold tracking-[1px]">
        <a href="/">
          <span className="text-accent">▮▮▮</span> GIG TRACKER
        </a>
        <nav className="ml-auto flex items-center gap-3 sm:gap-6">
          <a className="hover:text-accent" href={admin ? "/" : "/admin"}>
            {admin ? "Dashboard" : "Admin"} ↗
          </a>
          <button
            type="button"
            disabled={!signedIn}
            className={button + " px-3 py-2 tracking-normal disabled:invisible"}
            onClick={() => signOut(auth)}
          >
            Sign out
          </button>
        </nav>
      </header>
      {!admin ? (
        <>
          {msg && (!publicData || msg !== "Loading…") && <p role="status">{msg}</p>}
          {publicData && <Board artists={publicData} />}
        </>
      ) : data ? (
        <Editor initial={data} />
      ) : msg ? (
        <p className={note}>{msg}</p>
      ) : (
        <Login />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
