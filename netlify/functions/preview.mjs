import { sourceUrl } from "../../server/scrapers/partyflock.mjs";
import { skiddle } from "../../server/scrapers/skiddle.mjs";
import { manualOnly, skiddleArtistId } from "../../shared/modes.mjs";
import { extract } from "../../server/scrapers/extract.mjs";
import { get } from "node:https";
import { lookup } from "node:dns/promises";
import ip from "ipaddr.js";
export async function publicAddress(url) {
  const u = new URL(url);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    ip.isValid(u.hostname)
  )
    throw Error("Use an HTTPS domain");
  const { address } = await lookup(u.hostname, { family: 4 });
  if (ip.parse(address).range() !== "unicast") throw Error("Public sites only");
  return address;
}
export async function download(url, redirects = 3) {
  if (manualOnly(url)) throw Error("Manual source");
  const u = new URL(url);
  const address = await publicAddress(url);
  return new Promise((resolve, reject) => {
    get(
      u,
      {
        agent: false,
        headers: { "User-Agent": "ArtistGigTracker/1.0", Accept: "text/html" },
        family: 4,
        lookup: (_, opts, cb) => cb(null, address, 4),
        signal: AbortSignal.timeout(12000),
      },
      (res) => {
        if (
          redirects &&
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers.location
        ) {
          res.destroy();
          try {
            resolve(
              download(new URL(res.headers.location, u).href, redirects - 1),
            );
          } catch (error) {
            reject(error);
          }
          return;
        }
        if (res.statusCode !== 200) {
          res.destroy();
          return reject(
            Error(
              res.statusCode === 403
                ? "Blocked (HTTP 403)"
                : "HTTP " + res.statusCode,
            ),
          );
        }
        let html = "";
        res
          .setEncoding("utf8")
          .on("data", (chunk) => {
            html += chunk;
            if (html.length > 3000000) res.destroy(Error("Page too large"));
          })
          .on("error", reject)
          .on("end", () => resolve(html));
      },
    ).on("error", reject);
  });
}
export async function handlePreview(req, render) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return new Response(null, { status: 401 });
  const auth = await fetch(
    "https://firestore.googleapis.com/v1/projects/sjaak-gig-tracker/databases/(default)/documents/private/artists",
    { headers: { authorization } },
  );
  if (!auth.ok) return new Response(null, { status: 403 });
  try {
    return Response.json(await previewSource(await req.json(), render));
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

export default (req) =>
  handlePreview(req, async (...args) =>
    (await import("../../server/scrapers/browser.mjs")).render(...args),
  );

export async function previewSource({ url, selector, mode = "auto" }, render) {
  url = sourceUrl(url);
  if (manualOnly(url) || mode === "manual") throw Error("Manual source");
  const id = skiddleArtistId(url);
  if (id) return skiddle(id);
  if (mode === "browser" && !render)
    throw Error("Browser mode requires yarn dev");
  let result;
  if (mode !== "browser") {
    const html = await download(url);
    try {
      result = { ...extract(html, url, selector), method: "HTML" };
    } catch (e) {
      if (!render || mode !== "auto" || e.message !== "Selector did not match")
        throw e;
    }
    if (
      !render ||
      mode !== "auto" ||
      result?.gigs.length ||
      result?.links.length ||
      !/<script[ >]/i.test(html) ||
      /^(www\.)?(songkick\.com|link\.me|linktr\.ee)$/.test(
        new URL(url).hostname,
      )
    ) {
      if (!result) throw Error("Selector did not match");
      return result;
    }
  }
  const rendered = await render(url, selector);
  return { ...rendered, method: "Browser" };
}
