import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { publicAddress } from "./netlify/functions/preview.mjs";
import { manualOnly } from "./modes.mjs";
import { extract } from "./extract.mjs";

export async function render(url, selector) {
  if (manualOnly(url)) throw Error("Manual source");
  await publicAddress(url);
  const browser = await chromium.launch({
    channel: existsSync(chromium.executablePath()) ? undefined : "chrome",
    chromiumSandbox: true,
  });
  try {
    const context = await browser.newContext({
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    await context.routeWebSocket("**/*", (ws) => ws.close());
    await context.route("**/*", async (route) => {
      const req = route.request();
      if (
        req.method() !== "GET" ||
        !["document", "script", "stylesheet", "xhr", "fetch"].includes(
          req.resourceType(),
        ) ||
        (req.isNavigationRequest() && manualOnly(req.url()))
      )
        return route.abort();
      try {
        await publicAddress(req.url());
      } catch {
        return route.abort();
      }
      await route.continue();
    });
    const page = await context.newPage();
    const nitepunk = new URL(url).hostname === "nitepunk.world";
    let feedError = false;
    page.on("requestfailed", (req) => {
      if (
        req.resourceType() === "fetch" &&
        new URL(req.url()).hostname === "rest.bandsintown.com"
      )
        feedError = true;
    });
    page.on("response", (r) => {
      if (
        r.status() >= 400 &&
        new URL(r.url()).hostname === "rest.bandsintown.com"
      )
        feedError = true;
    });
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 18000,
    });
    if (!response?.ok()) throw Error("Browser HTTP " + response?.status());
    if (nitepunk)
      await page
        .locator("#tour-list .tour-item, #tour-list .no-shows")
        .first()
        .waitFor({ state: "attached", timeout: 10000 });
    else {
      await page
        .waitForLoadState("networkidle", { timeout: 6000 })
        .catch(() => {});
      if (selector)
        await page
          .locator(selector)
          .first()
          .waitFor({ state: "attached", timeout: 5000 });
    }
    if (feedError && nitepunk) throw Error("Tour feed unavailable");
    return extract(await page.content(), url, selector);
  } finally {
    await browser.close();
  }
}
