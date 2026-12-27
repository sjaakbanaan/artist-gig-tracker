import { credentials, connect } from "../../server/store.mjs";
import { collect, finish } from "../../server/daily.mjs";
import { localDate } from "../../shared/publish.mjs";
import { previewSource } from "./preview.mjs";
import { render } from "../../server/scrapers/browser.mjs";
export default async (req) => {
  const account = credentials();
  if (
    req.method !== "POST" ||
    !account.secret ||
    req.headers.get("x-tracker") !== account.secret
  )
    return;
  const day = localDate();
  await connect(account, async (db) => {
    if ((await db.daily()).some((r) => r.day === day)) return;
    const results = await collect(await db.artists(), (s) =>
      previewSource(s, render),
    );
    const run = await db.commit((state) => finish(state, results, day));
    console.log(
      "Scan completed",
      run?.checked,
      run?.published,
      run?.issues.length,
    );
  });
};
