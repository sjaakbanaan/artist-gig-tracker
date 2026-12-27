import { readFileSync } from "node:fs";
import { connect } from "../../server/store.mjs";

export function withWorker(fn) {
  const account = JSON.parse(readFileSync(new URL("../../.env.worker", import.meta.url), "utf8"));
  return connect(account, fn);
}
