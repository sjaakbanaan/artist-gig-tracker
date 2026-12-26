import { credentials, connect } from "../../server/store.mjs";
import { collect, finish } from "../../server/daily.mjs";
import { localDate } from "../../server/publish.mjs";
import { previewSource } from "./preview.mjs";
import { render } from "../../browser.mjs";
export default async (req) => {
  const account = credentials();
  if (
    req.method !== "POST" ||
    !account.secret ||
    req.headers.get("x-tracker") !== account.secret
  )
    return;
  const day = localDate();
  const { force } = await req.json();
  await connect(account, async (db) => {
    if (!force && (await db.daily()).some((r) => r.day === day)) return;
    const results = await collect(await db.artists(), (s) =>
      previewSource(s, render),
    );
    const run = await db.commit((state) => finish(state, results, day, force));
    console.log(
      "Scan completed",
      run?.checked,
      run?.published,
      run?.issues.length,
    );
  });
};
