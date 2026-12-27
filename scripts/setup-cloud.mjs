import { randomBytes, createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
const path = ".env.weekly";
const key = () => randomBytes(32).toString("base64url");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const rotate = process.argv.includes("--rotate");
if (!rotate && !existsSync(path)) throw new Error("Missing .env.weekly. Use --rotate to create a new code.");
const weekly = rotate ? key() : JSON.parse(readFileSync(path, "utf8")).weekly;
if (!weekly) throw new Error("Missing weekly code");
const policy = { weekly: digest(weekly) };
execFileSync(
  process.env.NETLIFY_CLI || "netlify",
  [
    "env:set",
    "CODEX_POLICY",
    Buffer.from(JSON.stringify(policy)).toString("base64"),
    "--context",
    "production",
    "--force",
  ],
  {
    env: {
      ...process.env,
      NETLIFY_SITE_ID: "b41cae0e-f487-427d-9bd8-fc40ee0f0ee5",
    },
    stdio: "pipe",
  },
);
if (rotate) writeFileSync(path, JSON.stringify({ weekly }), { mode: 0o600 });
console.log("Policy configured. Deploy to activate.");
