import { modeFor, manualOnly, type Mode } from "./modes.mjs";
import { parseAgenda } from "./manual";
import { scan, type Report } from "./scan";
import { useState, useEffect, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  sendPasswordResetEmail,
} from "firebase/auth";
import { getFirestore, doc, getDoc, writeBatch } from "firebase/firestore/lite";
import config from "./config.json";
import "./style.css";

type Gig = {
  date: string;
  venue: string;
  city: string;
  country: string;
  url: string;
  added: number;
};
type Source = { mode?: Mode; url: string; selector: string; status: string };
type Artist = { name: string; sources: Source[]; gigs: Gig[] };
type Result = {
  method?: string;
  links: { title: string; href: string }[];
  gigs: Gig[];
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

function Board({ artists }: { artists: Artist[] }) {
  const [filters, set] = useState(["", "", "", ""]);
  const gigs = artists
    .flatMap((a) =>
      a.gigs.map((g) => ({ ...g, artist: a.name, month: g.date.slice(0, 7) })),
    )
    .filter((g) => g.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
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
              set(filters.map((v, j) => (i === j ? e.target.value : v)))
            }
          >
            <option value="">
              {["All artists", "All countries", "All cities", "All months"][i]}
            </option>
            {[
              ...new Set(
                i ? gigs.map((g) => g[k]) : artists.map((a) => a.name),
              ),
            ]
              .sort()
              .map((v) => (
                <option key={v}>{v}</option>
              ))}
          </select>
        ))}
        <button className={button} onClick={() => set(["", "", "", ""])}>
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
        const isNL = /^(nl|nld|nederland|(?:the )?netherlands)$/i.test(
          g.country.trim(),
        );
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
              <div className="col-start-2 md:col-auto">{g.venue}</div>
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
          const { user } = await (
            mode === "create"
              ? createUserWithEmailAndPassword
              : signInWithEmailAndPassword
          )(auth, email, pw);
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
      <button className={button} id="create">
        First visit · Create account
      </button>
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
      {valid && (
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          className="text-accent"
        >
          Open agenda ↗
        </a>
      )}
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
function Editor({ initial }: { initial: Artist[] }) {
  const [artists, set] = useState(initial),
    [msg, status] = useState(""),
    [busy, lock] = useState(false);
  const [results, show] = useState<Record<string, Result>>({});
  function update() {
    setReport(undefined);
    set([...artists]);
    status("Unsaved changes");
  }
  async function save() {
    lock(true);
    try {
      const batch = writeBatch(db);
      batch.set(privateDoc, { json: JSON.stringify(artists) });
      batch.set(dashboard, {
        json: JSON.stringify(artists.map(({ name, gigs }) => ({ name, gigs }))),
      });
      await batch.commit();
      status("Saved");
    } catch (e) {
      status(String(e));
    } finally {
      lock(false);
    }
  }
  const [report, setReport] = useState<Report>();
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
  async function scanAll() {
    lock(true);
    try {
      await scan(artists, preview, setReport);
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
          <div className="sticky top-0 bg-black py-3 flex gap-2 items-center">
            <button
              className={button}
              type="button"
              onClick={() => {
                artists.push({ name: "", sources: [], gigs: [] });
                update();
              }}
            >
              + Artist
            </button>
            <button className={primary}>Save & publish</button>
            <button type="button" className={button} onClick={scanAll}>
              Scan all artists
            </button>
            {busy ? "Working…" : msg}
          </div>
          {report && (
            <section className="my-4 rounded-lg border border-divider bg-row p-4">
              <div
                aria-live="polite"
                className="flex flex-wrap justify-between gap-2"
              >
                <strong>
                  {report.checked === report.total
                    ? "Scan complete"
                    : "Scanning…"}{" "}
                  · {report.checked}/{report.total} sources
                </strong>
                <span className="text-orange-300">
                  {report.manual} manual ·{" "}
                  {report.logs.filter((l) => l.failed).length} failed
                </span>
              </div>
              <progress
                className="w-full accent-accent"
                value={report.checked}
                max={report.total || 1}
              />
              <p className={note}>
                Read-only scan · {report.known} known listings skipped. Add gigs
                to your draft, then use Save & publish to update the dashboard.
              </p>
              {[false, true].map((review) => {
                const hits = report.hits.filter(
                  (h) => Boolean(h.related.length) === review,
                );
                return (
                  <Fragment key={String(review)}>
                    <h2 className={subheading}>
                      {review ? "Possible duplicates" : "New gigs"} ·{" "}
                      {hits.length}
                    </h2>
                    {hits.map(({ artist, gig, related, sources }, index) => (
                      <div
                        key={index}
                        className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3"
                      >
                        <div>
                          <a
                            className="hover:text-accent"
                            href={gig.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {gig.date} · <strong>{artist.name}</strong> ·{" "}
                            {gig.venue} · {gig.city}, {gig.country} ↗
                          </a>
                          <div className="text-sm text-muted">
                            {sources.map((url) => (
                              <a
                                key={url}
                                className="mr-3 underline"
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {new URL(url).hostname}
                              </a>
                            ))}
                          </div>
                          {related.map((g, j) => (
                            <div key={j} className="text-sm text-orange-300">
                              Compare · {g.date} · {g.venue} · {g.city}
                            </div>
                          ))}
                        </div>
                        <button
                          className={button}
                          type="button"
                          disabled={artist.gigs.includes(gig)}
                          onClick={() => {
                            artist.gigs.push(
                              Object.assign(gig, { added: Date.now() }),
                            );
                            set([...artists]);
                            status("Unsaved changes");
                          }}
                        >
                          {artist.gigs.includes(gig)
                            ? "Added"
                            : "+ Add to draft"}
                        </button>
                      </div>
                    ))}
                  </Fragment>
                );
              })}
              <details>
                <summary className="cursor-pointer py-3">
                  Source results ({report.logs.length})
                </summary>
                {report.logs.map((l, i) => (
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
                      className={l.failed ? "text-orange-300" : "text-muted"}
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
                value={a.name}
                onChange={(e) => {
                  a.name = e.target.value;
                  update();
                }}
              />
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
              {a.sources.map((s, j) => {
                const manual = modeFor(s) === "manual";
                const r =
                  results[JSON.stringify([s.url, s.selector, modeFor(s)])];
                return (
                  <section key={j} className="py-2.5">
                    <div className="flex flex-wrap gap-2">
                      <select
                        className={field}
                        aria-label="Source mode"
                        value={modeFor(s)}
                        disabled={manualOnly(s.url)}
                        onChange={(e) => {
                          s.mode = e.target.value as Mode;
                          s.status = "Untested";
                          update();
                        }}
                      >
                        <option value="auto">
                          {import.meta.env.DEV ? "Auto" : "Auto (HTML only)"}
                        </option>
                        <option value="html">HTML</option>
                        <option disabled={!import.meta.env.DEV} value="browser">
                          {import.meta.env.DEV
                            ? "Browser"
                            : "Browser (local only)"}
                        </option>
                        <option value="manual">Manual</option>
                      </select>
                      {(["url", "selector"] as const)
                        .filter((k) => !manual || k === "url")
                        .map((k) => (
                          <input
                            className={k === "url" ? field + " grow" : field}
                            key={k}
                            required={k === "url"}
                            pattern={k === "url" ? "https://.+" : undefined}
                            placeholder={
                              k === "url"
                                ? "https://…"
                                : "CSS selector (optional)"
                            }
                            value={s[k]}
                            onChange={(e) => {
                              s[k] = e.target.value;
                              s.status = "Untested";
                              update();
                            }}
                          />
                        ))}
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
                    {manual ? (
                      <ManualImport
                        key={s.url}
                        artist={a}
                        source={s}
                        update={update}
                      />
                    ) : (
                      <p className={note}>{s.status}</p>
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
  const [data, set] = useState<Artist[]>(),
    [msg, status] = useState("Loading…");
  useEffect(() => {
    const read = () =>
      load()
        .then(set)
        .catch(() => status("Unable to load. Check your account permissions."));
    if (!admin) {
      void read();
      return;
    }
    return onAuthStateChanged(auth, (u) => {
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
          {admin && auth.currentUser && (
            <button
              type="button"
              className={button + " px-3 py-2 tracking-normal"}
              onClick={() => signOut(auth)}
            >
              Sign out
            </button>
          )}
        </nav>
      </header>
      {data ? (
        admin ? (
          <Editor initial={data} />
        ) : (
          <Board artists={data} />
        )
      ) : msg ? (
        <p className={note}>{msg}</p>
      ) : (
        <Login />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
