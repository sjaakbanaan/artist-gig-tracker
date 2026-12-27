import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
const email = process.env.ADMIN_EMAIL;
if (!email || !/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
  throw new Error("Set a valid ADMIN_EMAIL before generating Firestore rules.");
}

// Firebase Rules cannot read environment variables. Keep the generated
// policy outside dist and covered by both Vite and Git's .env.* exclusions.
const template = readFileSync("firebase/firestore.rules", "utf8");
if (!template.includes("__ADMIN_EMAIL__"))
  throw new Error("Missing admin placeholder");
writeFileSync(
  "firebase/.env.firestore.rules",
  template.replace("__ADMIN_EMAIL__", email),
  { mode: 0o600 },
);
