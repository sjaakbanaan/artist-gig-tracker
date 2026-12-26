import { randomBytes, createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
const path = ".env.e2";
const key = () => randomBytes(32).toString("base64url");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const codes = existsSync(path)
  ? JSON.parse(readFileSync(path, "utf8"))
  : { weekly: key() };
if (process.argv.includes("--rotate")) codes.weekly = key();
codes.trial = key();
writeFileSync(path, JSON.stringify(codes), { mode: 0o600 });
const policy = {
  weekly: digest(codes.weekly),
  trial: digest(codes.trial),
  until: Date.now() + 45 * 60000,
};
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
console.log("Policy configured. Deploy to activate.");
