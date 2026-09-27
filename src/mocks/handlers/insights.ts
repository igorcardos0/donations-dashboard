import type { CheckoutBenchmark, CheckoutPageStat } from '@core/models';
import { addDays, parseWall, todaySp, ymd } from '@domain/dates';
import { now } from '../db/clock';
import { db } from '../db/db';
import { collect, type Row } from '../engine/records';
import { failIssues, ok, route } from '../http';

const DATE = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/;

/** Página (domínio sem www + 1º segmento), igual a page_domain/page_slug do backend. */
function pageKey(url: string | null): { domain: string; slug: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return { domain: u.hostname.toLowerCase().replace(/^www\./, ''), slug: (u.pathname.split('/').filter(Boolean)[0] ?? '').toLowerCase() };
  } catch {
    return null;
  }
}

type Agg = { checkouts: number; paid: number; cents: number; url: string | null };

/** Conversão do checkout: pendentes + pagos pelo checkout (sem Pix direto/recorrência). */
function aggregate(rows: Row[]): Map<string, Agg & { domain: string; slug: string }> {
  const out = new Map<string, Agg & { domain: string; slug: string }>();
  for (const { r, seed } of rows) {
    const k = pageKey(r.pageUrl);
    if (!k) continue;
    const paidFunnel = r.event === 'paid' && !seed.synthetic;
    if (r.event !== 'initiate_checkout' && !paidFunnel) continue;
    const key = `${k.domain}|${k.slug}`;
    const a = out.get(key) ?? { ...k, checkouts: 0, paid: 0, cents: 0, url: r.pageUrl?.split('?')[0] ?? null };
    a.checkouts += 1;
    if (paidFunnel) {
      a.paid += 1;
      a.cents += r.amountCents ?? Math.round(Number(r.amount ?? 0) * 100);
    }
    out.set(key, a);
  }
  return out;
}

const benchCache = new Map<string, { at: number; value: CheckoutBenchmark | null }>();

function benchmark(regionUs: boolean, exclude: string): CheckoutBenchmark | null {
  const key = `${regionUs}|${exclude}`;
  const hit = benchCache.get(key);
  if (hit && now() - hit.at < 5 * 60_000) return hit.value;
  const to = todaySp(now());
  const from = ymd(addDays(parseWall(to), -30));
  const rates: number[] = [];
  let projects = 0;
  for (const f of db.state.funnels.filter((x) => x.isActive && x.slug !== exclude && Boolean(x.donationRegionUs) === regionUs)) {
    const pages = [...aggregate(collect(f.slug, { dataFrom: from, dataTo: to })).values()].filter((p) => p.checkouts >= 30);
    if (pages.length) projects++;
    rates.push(...pages.map((p) => p.paid / p.checkouts));
  }
  rates.sort((a, b) => a - b);
  const q = (p: number) => {
    const i = (rates.length - 1) * p;
    return rates[Math.floor(i)] + (rates[Math.ceil(i)] - rates[Math.floor(i)]) * (i - Math.floor(i));
  };
  const value = rates.length >= 3 ? { projects, pages: rates.length, median: q(0.5), p75: q(0.75), best: rates[rates.length - 1] } : null;
  benchCache.set(key, { at: now(), value });
  return value;
}

/** POST /funnels/:slug/records/checkouts — igual ao src/insights do backend. */
export const insightsHandlers = () => [
  route('post', '/funnels/:slug/records/checkouts', { perm: 'registros.view', scope: 'slug' }, ({ funnel, body }) => {
    const b = (body ?? {}) as { dataFrom?: string | null; dataTo?: string | null };
    if ((b.dataFrom && !DATE.test(b.dataFrom)) || (b.dataTo && !DATE.test(b.dataTo))) return failIssues('Data inválida.', ['dataFrom']);
    const rows = collect(funnel.slug, { dataFrom: b.dataFrom ?? null, dataTo: b.dataTo ?? null });
    const start = (b.dataFrom ?? todaySp(now())).slice(0, 10);
    const history = aggregate(
      collect(funnel.slug, { dataFrom: ymd(addDays(parseWall(start), -30)), dataTo: ymd(addDays(parseWall(start), -1)) }),
    );
    const currencies = new Map<string, number>();
    for (const { r } of rows) if (r.event === 'paid') currencies.set((r.currency ?? 'BRL').toUpperCase(), (currencies.get((r.currency ?? 'BRL').toUpperCase()) ?? 0) + 1);
    const currency = [...currencies.entries()].sort((a, c) => c[1] - a[1])[0]?.[0] ?? (funnel.donationRegionUs ? 'USD' : 'BRL');
    const pages: CheckoutPageStat[] = [...aggregate(rows).entries()]
      .map(([key, a]) => ({
        domain: a.domain,
        slug: a.slug,
        url: a.url,
        checkouts: a.checkouts,
        paid: a.paid,
        valueCents: a.cents,
        history: { checkouts: history.get(key)?.checkouts ?? 0, paid: history.get(key)?.paid ?? 0 },
      }))
      .sort((a, c) => c.paid - a.paid)
      .slice(0, 30);
    return ok({ region: funnel.donationRegionUs ? 'US' : 'BR', currency, pages, benchmark: benchmark(Boolean(funnel.donationRegionUs), funnel.slug) });
  }),
];
