import { modeFor } from '../modes.mjs';
import { localDate, publish } from './publish.mjs';
import { setTimeout as delay } from 'node:timers/promises';

export function due(now) {
  return (
    new Intl.DateTimeFormat('nl-NL', {
      timeZone: 'Europe/Amsterdam',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now) === '06'
  );
}
export async function collect(artists, preview) {
  const jobs = artists.flatMap((a) =>
    a.sources
      .filter((s) => modeFor(s) !== 'manual')
      .map((s) => ({
        artist: a.name,
        url: s.url,
        selector: s.selector || '',
        mode: modeFor(s),
      }))
  );
  const results = [];
  const active = new Set();
  async function work() {
    while (jobs.length) {
      const index = jobs.findIndex((j) => !active.has(host(j.url)));
      if (index < 0) return;
      const [job] = jobs.splice(index, 1);
      const domain = host(job.url);
      active.add(domain);
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const { gigs, method } = await preview(job);
          results.push({ ...job, gigs, attempt, method });
          break;
        } catch (e) {
          const error = String(e.message).split('\n')[0].slice(0, 160);
          if (
            attempt === 1 &&
            !/403|Selector|Manual source|Public sites|HTTPS domain|429/.test(
              error
            )
          ) {
            await delay(1200);
            continue;
          }
          results.push({ ...job, error, attempt, gigs: [] });
        }
      }
      active.delete(domain);
    }
  }
  await Promise.all([work(), work(), work()]);
  return results;
}
function host(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function finish(state, results, day, force = false) {
  if (!force && state.history.some((r) => r.day === day)) return;
  const items = [],
    issues = [];
  let checked = 0;
  const at = new Date().toISOString();
  for (const r of results) {
    const artist = state.artists.find((a) => a.name === r.artist);
    const source = artist?.sources.find(
      (s) =>
        s.url === r.url &&
        (s.selector || '') === r.selector &&
        modeFor(s) === r.mode
    );
    if (!source) continue;
    checked++;
    source.lastChecked = at;
    source.status = r.error || r.method + ' · ' + r.gigs.length + ' gigs';
    if (r.error) {
      issues.push(r.artist + ' · ' + host(r.url) + ' · ' + r.error);
      continue;
    }
    source.lastSuccess = at;
    for (const g of r.gigs)
      items.push({
        ...g,
        artist: r.artist,
        source: r.url,
        uncertain:
          g.performers?.length &&
          !g.performers.some((n) => n.toLowerCase() === r.artist.toLowerCase()),
      });
  }
  const summary = publish(state, items, day);
  const run = { day, at, checked, issues, ...summary };
  state.history.unshift(run);
  return run;
}
