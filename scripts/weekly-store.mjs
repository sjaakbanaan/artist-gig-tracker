import { readFileSync } from "node:fs";
import { entries } from "../server/entries.mjs";
export { entries };
import { connect } from "../server/store.mjs";
import { localDate } from "../server/publish.mjs";
export const withWorker = (fn) =>
  connect(
    JSON.parse(readFileSync(new URL("../.env.worker", import.meta.url))),
    fn,
  );
export async function sources() {
  const today = localDate();
  return withWorker(async (db) => ({
    today,
    artists: entries(await db.artists(), today),
  }));
}
