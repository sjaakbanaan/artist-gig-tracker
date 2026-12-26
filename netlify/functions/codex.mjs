import { connect, credentials } from "../../server/store.mjs";
import { access, manifest, submit, Invalid } from "../../server/cloud.mjs";
import { localDate } from "../../server/publish.mjs";
export const config = {
  path: ["/api/codex/artists", "/api/codex/results"],
  rateLimit: {
    action: "rate_limit",
    aggregateBy: ["ip", "domain"],
    windowLimit: 30,
    windowSize: 60,
  },
};
const reply = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
export default async (req) => {
  try {
    const now = new Date();
    const policy = JSON.parse(
      Buffer.from(process.env.CODEX_POLICY, "base64").toString(),
    );
    const slot = access(req.headers.get("authorization"), policy, now);
    if (!slot) return reply({ error: "Unauthorized" }, 401);
    const path = new URL(req.url).pathname;
    if (path === "/api/codex/artists" && req.method === "GET") {
      return await connect(credentials(), async (db) =>
        reply(manifest(await db.artists(), localDate(now), slot)),
      );
    }
    if (path !== "/api/codex/results" || req.method !== "POST")
      return reply({}, 405);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return reply({}, 415);
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 200000) return reply({}, 413);
    const body = JSON.parse(raw);
    return await connect(credentials(), async (db) =>
      reply(
        await db.commit((state) => submit(state, body, localDate(now), slot)),
      ),
    );
  } catch (e) {
    if (e instanceof Invalid) return reply({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return reply({ error: "Invalid JSON" }, 400);
    console.error("Weekly sync failed", e.code || e.name);
    return reply({ error: "Sync unavailable" }, 503);
  }
};
