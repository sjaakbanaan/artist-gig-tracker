# Gig Tracker

Gig Tracker collects upcoming shows for artists you follow. Visitors see the published calendar. Only the administrator can change artists, sources, and shows. The artist list lives in Firestore. You do not need to maintain a JSON file or redeploy when an artist is added.

- [Dashboard](https://artist-gig-tracker.netlify.app/) · [Admin](https://artist-gig-tracker.netlify.app/admin)
- React and TypeScript for the interface, Tailwind for styling, and Vite for the local server and build.
- Firebase Authentication for sign-in, Firestore for storage, and Netlify Functions for fetching calendars.
- A separate weekly Codex task checks Resident Advisor, Bandsintown, LiveOnPulse, and public Instagram profiles. The daily scanner does not use a language model.

## Browser cache

The dashboard stores only public artist names and gigs in `localStorage` under `gig-tracker:dashboard:v1`. Within 15 minutes, a later visit reuses the same data without reading Firestore again. After that, the dashboard shows the existing list while it fetches new data in the background. A visible tab also refreshes on its own. A hidden tab checks the data as soon as you return.

After **Save & publish**, or a manual sync with new publications, other dashboard tabs in the same browser and on the same origin get the new list immediately. Other devices, localhost, and the production site each have their own cache. After a scheduled scan, a change can therefore take up to 15 minutes to appear.

If a network error occurs, the last saved gigs stay visible with a notice. The dashboard tries to load again after one minute. The admin page always reads directly from Firestore.

## Add an artist

1. Open `/admin` and sign in with the verified administrator account.
2. Click **+ Artist**. The input field opens at the bottom of the list. Use a unique name. The scanner matches results by artist name.
3. For a new artist, paste text, a list, or comma-separated links into **Paste multiple links**. Each unique URL becomes an editable source immediately. Check the found links before saving. The paste field disappears after the first successful entry or after saving. For individual links, click **+ Source** and paste a public HTTPS link. Prefer the artist’s specific tour page.
4. Start with **Auto**. Use **Preview** to check that the found dates and locations are correct. Use ↗ to open the original page.
5. Click **Save & publish**. Scheduled tasks read the saved list on the next run.
6. Want results immediately? Open the artist and choose **Sync artist**. Check the scan report at the top and any proposals.

## What does each action do?

| Action                       | Scope                                            | Storage                                                                    |
| ---------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------- |
| Preview                      | One source                                       | Shows the found gigs, links, and optionally text. Importing adds a draft.  |
| Sync artist                  | The automatically readable sources of one artist | Publishes clear results immediately and queues uncertain cases for review. |
| Scan all artists             | All automatically readable sources               | Same publication rules as Sync artist.                                     |
| Save & publish               | Your changes in the editor                       | Saves artists, gigs, and review choices, and updates the dashboard.        |
| Refresh in the scan overview | Scan reports and reviews                         | Reads the recent status. Does not start a scan.                            |

Save pending changes first. If the artist list was changed at the same time, the scanner refuses to overwrite a stale version. Keep a copy of your input if needed and reload the editor.

**Sync artist** and **Scan all artists** skip Manual and Codex · weekly. For an artist with only those sources, the sync button is disabled. A scan does not delete existing gigs if a source is temporarily empty or returns an error.

### Retry failed sources

The last completed manual scan report stays visible in admin after a reload. It shows the time in Amsterdam, the published gigs, and the results per source. Open **Source results** to view all sources, with errors at the top. Click **failed** to see only the failed links, artists, and error messages. **Show all sources** restores the full overview.

**Retry failed** scans only failed sources that still belong to the same artist and are automatically readable. Save a changed selector first. For a changed URL, use **Sync artist**. Each completed manual scan, including a retry, replaces the previous report. Reports from scheduled scans are stored separately.

## Sources and recognition

| Mode           | Behavior                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auto           | Reads HTML and can try a browser if the page is empty and script-driven.                                                                                |
| HTML           | Reads only the received HTML. Useful for testing the parser.                                                                                            |
| Browser        | Opens the page with Chromium and reads the rendered HTML.                                                                                               |
| Manual         | Paste shows by hand, for example `16 Jan 2027 \| Paradiso \| Amsterdam \| NL`. Add them to the draft and save.                                          |
| Codex · weekly | Only for supported links from Resident Advisor, Bandsintown, LiveOnPulse, and public Instagram profiles. The separate cloud task checks the saved URLs. |

An optional CSS selector such as `#content .agenda` limits the search area. The selected HTML still needs a recognizable structure. A selector that places structured data outside the search area can produce fewer results.

- **Own sites, booking agencies, and Songkick** are read through JSON-LD, embedded page data, and supported tour blocks, among other methods. A new site with free-form text may need its own parser.
- **Skiddle** uses the official [Events API](https://www.skiddle.com/api/) for HTTPS artist profiles such as [Noisia](https://www.skiddle.com/artists/Noisia-123457672/). Paste the profile URL and choose **Skiddle API** or leave the automatic selection in place. No selector is required. Preview, manual sync and daily scans use the numeric profile ID and check the returned lineup. Multiple-day festivals go to review because the start date may differ from the artist’s performance date. Responses are cached for up to an hour per running server process. Keep the Skiddle attribution and original event links intact. See the [API terms](https://www.skiddle.com/api/join.php) for non-commercial usage.
- **Partyflock** uses HTML microdata on artist pages. For [Ring Noord](https://partyflock.nl/artist/194115:ring-noord), Auto without a selector is enough. The scanner strips UTM parameters before fetching and reads the date, event title, city, country, and event link. Only when the title is missing is the venue name used. The local date is kept for a show around midnight. For a lineup spread across all days, the administrator must check the performance day.
- **Linktree and Link.me** can yield tour links. Add the relevant destination page as a source yourself. The scanner does not follow an unlimited chain of links.
- **LiveOnPulse** uses artist links such as `https://liveonpulse.com/artists/djrum`. The weekly task also searches indexed event pages on this platform. Shows can be missing if the index is incomplete. Choose Manual to take an artist link out of the weekly task.
- **Instagram** is experimental. Add a profile such as `https://www.instagram.com/imanunami/`. The weekly task searches only publicly indexed posts from that account. There is no login, no access to Stories, and no guarantee of complete coverage. If access is missing, `missing` appears. Individual posts and reels are not profile sources.
- **X** has no scanner of its own.

## Publishing and review

All scan routes use `shared/publish.mjs`. The scanner compares results with known gigs, earlier choices, and other results from the same scan.

- Clear new gigs appear on the dashboard immediately.
- Similar venue names for the same artist, date, and city can form one gig. For example, “The Salt Shed” and “Shed, The Salt Shed (Indoors)” can be treated as the same venue.
- Different locations on the same day, a missing country, a doubtful artist match, or an unclear festival day can lead to a proposal.
- Invalid or past dates, invalid links, and previously ignored listings are skipped.

**Accept** puts a proposal into the draft. Use **Edit** to correct the details first. **Ignore** remembers the rejection after you use **Save & publish**. The identity consists of artist, date, city, and venue. Another source with the same identity can therefore also be skipped. There is no restore button for saved rejections.

The dashboard shows upcoming gigs by date in the Europe/Amsterdam time zone. You can filter by artist, country, city, and month. The artist dropdown shows each artist’s total upcoming gigs across all countries, cities and months, regardless of active filters. Only the country filter is in the shareable URL, for example `/#NL` or `/#BE`. Reset clears the filters and the country code.

## Local development

Use Node.js 24, Yarn, and for Browser mode a local Chrome installation or Playwright’s Chromium build. Run the commands in the project directory.

```sh
yarn install --frozen-lockfile
yarn dev
```

Open the URL from the Vite output and add `/admin` for administration. Vite also provides the preview function locally. Scheduled Netlify tasks do not start with Vite.

**Note:** the local app uses the Firebase configuration from `firebase/config.json`. With the current configuration, Save & publish and both sync actions also write to production from localhost. Use the tests below for isolated checks. For a separate test environment, you must also change the project reference in `netlify/functions/preview.mjs`, the Firestore rules, and the deploy targets.

### Test and build

```sh
yarn test
yarn verify
yarn build
```

The tests use fictional calendars and in-memory storage, among other things. The build generates the Firestore rules, checks TypeScript, and writes the readable frontend to `dist/`. This build requires `ADMIN_EMAIL`. The build does not publish rules or the website.

You can also read one source from Node without changing Firestore. This example makes an external HTTP request and uses HTML only.

```sh
node --input-type=module <<'JS'
import { previewSource } from "./netlify/functions/preview.mjs";
const result = await previewSource({
  url: "https://partyflock.nl/artist/194115:ring-noord",
  mode: "html",
});
console.table(result.gigs);
JS
```

## Configuration and access

| Setting                 | Where                                    | Purpose                                                                                                   |
| ----------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| TELEGRAM_BOT_TOKEN      | Netlify Functions                        | Private bot credential. Never expose it to Vite or commit it.                                             |
| TELEGRAM_WEBHOOK_SECRET | Netlify Functions                        | Random secret shared only with the Telegram webhook.                                                      |
| TELEGRAM_CHAT_ID        | Netlify Functions                        | Numeric ID of the verified private recipient.                                                             |
| SKIDDLE_API_KEY         | Local .env and Netlify Functions         | Skiddle API access for artist pages. Restart Vite after changing the local key. Never use a VITE_ prefix. |
| ADMIN_EMAIL             | Local .env and Netlify build environment | Fills in the verified administrator address in the rules template.                                        |
| TRACKER_WORKER          | Netlify Functions                        | Base64-encoded JSON with the limited Firebase worker account and the internal call secret.                |
| CODEX_POLICY            | Netlify Functions                        | Base64-encoded JSON with the weekly access code hash.                                                     |
| .env.worker             | Local only, if needed                    | Worker account for local maintenance scripts.                                                             |
| .env.weekly             | Local only, if needed                    | Private weekly access code.                                                                               |

Base64 is not encryption. Keep these values out of Git, browser code, logs, and screenshots. Do not use a VITE_ prefix for secrets. The public Firebase client configuration does not grant admin rights by itself.

1. In your own Firebase project, enable email/password and Firestore. Verify the administrator address and configure the allowed domains.
2. Check the worker UID in `firebase/firestore.rules`. The worker has limited access and may only read review choices.
3. Locally, set `ADMIN_EMAIL=beheerder@example.org` in `.env` with your real administrator address. `scripts/prepare-rules.mjs` creates `firebase/.env.firestore.rules`. Edit the template, not the generated file.
4. Check the target project in `package.json` before you use `yarn deploy:rules`. This command changes the active Firestore rules. A normal frontend deploy does not.

### Firestore documents

The app stores the content of each document as JSON in the `json` field.

| Path                   | Content                                                    |
| ---------------------- | ---------------------------------------------------------- |
| public/dashboard       | Publicly readable artist names and gigs                    |
| private/artists        | Artists, sources, source status, and gigs                  |
| private/codex          | Open proposals and weekly reports                          |
| private/codexDecisions | Saved choices per gig                                      |
| private/manual         | Latest manual scan, including source results and errors    |
| private/daily          | Daily scan reports and a separate telegram delivery ledger |

The public and private versions are updated together in a transaction when publishing. The storage is intended for a small list. Check document size and scan duration as the list grows.

## Automation

**Daily at 06:00 in Amsterdam.** Netlify calls `daily.mjs` at 04:00 and 05:00 UTC. The local time check picks the correct run for summer and winter time. The secured background function fetches the artists, checks the sources, and processes the results. A saved daily report prevents a second regular run on the same day.

**Weekly on Sunday.** The separate Codex cloud task is scheduled for 10:00 Amsterdam time. The weekly code works on Sunday from 09:00 to 12:00. The task fetches the selected sources via `GET /api/codex/artists` and delivers one result per week via `POST /api/codex/results`. The server validates the result before publication. A Netlify deploy does not create this external schedule.

When rotating the weekly code, the Netlify configuration and the private instructions of the cloud task must stay in sync. First check the fixed site ID in `scripts/setup-cloud.mjs`. Run `node scripts/setup-cloud.mjs --rotate` to replace the production hash and local code. Update the private task and redeploy. Do not use it as part of a normal build.

### Telegram notifications

Open **Telegram alerts** in `/admin`, select one or more countries and click **Save & publish**. The default is the Netherlands. Clearing the selection pauses alerts. Enabling a country skips gigs already published there.

The scheduled function in `netlify/functions/telegram.mjs` checks the saved artist list once an hour at minute 10. It requires the bot token, chat ID and the existing worker credentials. The first run records upcoming gigs in the selected countries without sending old announcements. Later runs send the artist, date, venue, city and event link for each new gig in those countries. This includes approved proposals and manually saved shows. Pending proposals do not trigger alerts.

The function handles up to five notifications per run. It records successful deliveries and retries failed sends on the next run. A short lease prevents overlapping runs. If Telegram accepts a message but the delivery record cannot be saved, a retry may send it again. Keep the delivery ledger when updating daily reports. Resetting it makes the next run a silent baseline.

The webhook at `/.netlify/functions/telegram-start` responds to `/start` in the configured private chat only. Register it with Telegram using `setWebhook` and the matching `secret_token`. The webhook does not run scans or change recipients.

To change recipients, start a private chat with the bot, verify the intended chat ID, update the production variables and redeploy. Never paste the bot token into a public URL, issue, or log. Run `node --test tests/telegram.test.mjs` to test with mock messages.

## Publish on Netlify

First check the tests, the build, and the target project. Use the existing Netlify site with the correct production variables. The manual route for an already built version is:

```sh
netlify status
netlify deploy --prod --no-build --dir=dist --functions=netlify/functions --site artist-gig-tracker
```

Then check the homepage, `/#NL`, `/admin`, and `/favicon.svg`. After the next scheduled run, look at the scan overview. A Git push starts a deploy only if the site is linked for that.

## Troubleshooting

| Symptom                         | Check                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP 429                        | The source is rate-limiting requests. Wait before trying again. Use a direct artist link without tracking parameters.                 |
| No gigs, no error               | Check the page via ↗, try Preview without a selector, and compare HTML with Browser. Also check whether the shows are still upcoming. |
| Sync artist is greyed out       | Check that there is at least one source in Auto, HTML, or Browser.                                                                    |
| Gig is missing on the dashboard | Clear the filters, reload the dashboard, and check the date, proposals, previously ignored listings, and duplicate venues.            |
| Scan reports a conflict         | The data was changed elsewhere. Reload the editor before scanning again.                                                              |
| Weekly report is missing        | Check the external schedule, the Amsterdam time window, the weekly code, and the Netlify function logs.                               |
| No access to admin              | Check the verified email address and the published Firestore rules.                                                                   |

## Code map

- `src/` contains the dashboard, browser cache, editor and paste helpers.
- `shared/` contains source selection, manual scans, matching, publication and review logic shared by the browser and server.
- `server/scrapers/` contains the HTML, browser, Partyflock and Skiddle integrations.
- `server/` handles daily and weekly scans, storage and Telegram notifications.
- `netlify/functions/` contains HTTP handlers and scheduled jobs.
- `firebase/` contains the Firebase web configuration and rules template.
- `scripts/` contains configuration tools. Run `yarn status` with a local `.env.worker` to inspect scan history, artist counts and pending reviews without writing data.
- `tests/` contains offline tests. Every build runs `yarn verify` for type checks, unused code detection with Knip and the test suite.

When adding a new source, add a small HTML test with a future gig, a past date, and where possible a cancelled event. Check the parser without the network first, then the real source with Preview, and only then the publication step.
