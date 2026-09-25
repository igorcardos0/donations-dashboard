import type {
  FunnelDropoffSummary,
  IshLunaRecord,
  PaidBreakdownSummary,
  RecordFacets,
  RecordsQueryParams,
  RecordsStats,
  RecordsSummary,
  StatsGroup,
  StatsPoint,
} from '@core/models';
import { addDays, addHours, parseWall, spWall, wallToInstant, ymd, ymdHms } from '@domain/dates';
import { recordValue } from '@domain/money';
import { RECURRING_GATEWAYS } from '@domain/record-rules';
import { db } from '../db/db';
import { now } from '../db/clock';
import { materialize, type RecordSeed } from '../generator/records';

/**
 * Engine de consulta do mock — replica a semântica do backend para
 * POST /funnels/:slug/records/{query,facets,stats}.
 */

export interface Row {
  r: IshLunaRecord;
  seed: RecordSeed;
  valueNum: number | null;
}

type Dim = 'event' | 'campaign' | 'cause' | 'gateway' | 'country' | 'domain' | 'slug' | 'pixKey';

const USD_BRL = 5.42;

/** Converte dataFrom/dataTo ('YYYY-MM-DD' ou com hora) em instantes inclusivos. */
export function windowInstants(from?: string | null, to?: string | null): [number | null, number | null] {
  const f = from ? wallToInstant(from) : null;
  let t: number | null = null;
  if (to) t = /^\d{4}-\d{2}-\d{2}$/.test(to) ? wallToInstant(to) + 86_399_999 : wallToInstant(to) + 999;
  return [f, t];
}

/** Registros visíveis agora no projeto, dentro da janela de `data`, com edições aplicadas. */
export function collect(slug: string, params: Pick<RecordsQueryParams, 'dataFrom' | 'dataTo'>): Row[] {
  const [from, to] = windowInstants(params.dataFrom, params.dataTo);
  const nowMs = now();
  const patches = db.patchesFor(slug);
  const rows: Row[] = [];
  for (const seed of db.seedsInWindow(slug, from, to)) {
    const patch = patches[seed.base.leadId];
    if (patch?.deleted) continue;
    const r = materialize(seed, nowMs, patch);
    if (r) rows.push({ r, seed, valueNum: recordValue(r) });
  }
  return rows;
}

function inList(value: string | null, list: string[] | null | undefined, includeNull: boolean | undefined): boolean {
  const hasList = !!list && list.length > 0;
  if (!hasList && !includeNull) return true;
  if (value == null || value === '') return !!includeNull;
  return hasList ? list!.includes(value) : false;
}

function campaignOf(r: IshLunaRecord): string | null {
  return r.utmCampaign && r.utmCampaign.trim() ? r.utmCampaign : null;
}

type Predicate = (row: Row) => boolean;

function buildPredicates(p: Partial<RecordsQueryParams>): { dim: Dim | null; test: Predicate }[] {
  const preds: { dim: Dim | null; test: Predicate }[] = [];
  if (p.event) preds.push({ dim: 'event', test: (x) => x.r.event === p.event });
  if (p.campaignIn?.length || p.campaignIncludeNull)
    preds.push({ dim: 'campaign', test: (x) => inList(campaignOf(x.r), p.campaignIn, p.campaignIncludeNull) });
  if (p.causeIn?.length || p.causeIncludeNull) preds.push({ dim: 'cause', test: (x) => inList(x.r.cause, p.causeIn, p.causeIncludeNull) });
  if (p.gatewayIn?.length || p.gatewayIncludeNull)
    preds.push({ dim: 'gateway', test: (x) => inList(x.r.gateway, p.gatewayIn, p.gatewayIncludeNull) });
  if (p.countryIn?.length || p.countryIncludeNull)
    preds.push({ dim: 'country', test: (x) => inList(x.r.country, p.countryIn, p.countryIncludeNull) });
  const domains = p.domainHosts?.length ? p.domainHosts : p.domainIn;
  if (domains?.length || p.domainIncludeNull) preds.push({ dim: 'domain', test: (x) => inList(x.seed.domain, domains, p.domainIncludeNull) });
  const slugs = p.slugSegments?.length ? p.slugSegments : p.slugIn;
  if (slugs?.length || p.slugIncludeNull) preds.push({ dim: 'slug', test: (x) => inList(x.seed.pageSlug, slugs, p.slugIncludeNull) });
  if (p.pixKeyIn?.length || p.pixKeyIncludeNull) preds.push({ dim: 'pixKey', test: (x) => inList(x.seed.pixKey, p.pixKeyIn, p.pixKeyIncludeNull) });

  if (p.search && p.search.trim()) {
    const term = p.search.trim().toLowerCase();
    const digits = term.replace(/\D/g, '');
    preds.push({
      dim: null,
      test: ({ r }) =>
        (r.utmCampaign?.toLowerCase().includes(term) ?? false) ||
        (r.firstName?.toLowerCase().includes(term) ?? false) ||
        (r.lastName?.toLowerCase().includes(term) ?? false) ||
        `${r.firstName ?? ''} ${r.lastName ?? ''}`.toLowerCase().includes(term) ||
        (r.email?.toLowerCase().includes(term) ?? false) ||
        r.leadId.toLowerCase().includes(term) ||
        (digits.length >= 4 && (r.phone ?? '').replace(/\D/g, '').includes(digits)),
    });
  }
  if (p.valueMin != null) preds.push({ dim: null, test: (x) => x.valueNum != null && x.valueNum >= p.valueMin! });
  if (p.valueMax != null) preds.push({ dim: null, test: (x) => x.valueNum != null && x.valueNum <= p.valueMax! });
  if (p.paidFrom || p.paidTo) {
    const [pf, pt] = windowInstants(p.paidFrom, p.paidTo);
    preds.push({
      dim: null,
      test: ({ r }) => {
        if (!r.paidAt) return false;
        const at = wallToInstant(r.paidAt);
        return (pf == null || at >= pf) && (pt == null || at <= pt);
      },
    });
  }
  if (p.matchSource) {
    preds.push({
      dim: null,
      test: ({ r }) => (p.matchSource === 'unknown' ? r.event === 'paid' && r.matchSource == null : r.matchSource === p.matchSource),
    });
  }
  if (p.hasPhone != null) preds.push({ dim: null, test: ({ r }) => !!r.phone === p.hasPhone });
  if (p.hasRedirect != null) preds.push({ dim: null, test: ({ r }) => !!r.redirect === p.hasRedirect });
  if (p.hasPageUrl != null) preds.push({ dim: null, test: ({ r }) => !!r.pageUrl === p.hasPageUrl });
  if (p.feeCovered != null) preds.push({ dim: null, test: ({ r }) => (p.feeCovered ? r.feeCovered === true : r.feeCovered !== true) });
  return preds;
}

export function applyFilters(rows: Row[], p: Partial<RecordsQueryParams>, exclude?: Dim): Row[] {
  const preds = buildPredicates(p).filter((x) => x.dim !== exclude);
  if (!preds.length) return rows;
  return rows.filter((row) => preds.every((x) => x.test(row)));
}

function distinct(rows: Row[], get: (row: Row) => string | null): { values: string[]; hasNull: boolean } {
  const set = new Set<string>();
  let hasNull = false;
  for (const row of rows) {
    const v = get(row);
    if (v == null || v === '') hasNull = true;
    else set.add(v);
  }
  return { values: [...set].sort((a, b) => a.localeCompare(b, 'pt-BR')), hasNull };
}

/** Cada faceta aplica TODOS os filtros menos o próprio. */
export function facets(rows: Row[], p: Partial<RecordsQueryParams>): RecordFacets {
  const out: RecordFacets = {};
  const of = (dim: Dim) => applyFilters(rows, p, dim);
  out.events = distinct(of('event'), (x) => x.r.event).values;
  const c = distinct(of('campaign'), (x) => campaignOf(x.r));
  out.campaigns = c.values;
  out.campaignHasNull = c.hasNull;
  const cause = distinct(of('cause'), (x) => x.r.cause);
  out.causes = cause.values;
  out.causeHasNull = cause.hasNull;
  const gw = distinct(of('gateway'), (x) => x.r.gateway);
  out.gateways = gw.values;
  out.gatewayHasNull = gw.hasNull;
  const co = distinct(of('country'), (x) => x.r.country);
  out.countries = co.values;
  out.countryHasNull = co.hasNull;
  const dom = distinct(of('domain'), (x) => x.seed.domain);
  out.domains = dom.values;
  out.domainHasNull = dom.hasNull;
  const sl = distinct(of('slug'), (x) => x.seed.pageSlug);
  out.slugs = sl.values;
  out.slugHasNull = sl.hasNull;
  if (p.includePixKeyFacet || p.pixKeyIn?.length || p.pixKeyIncludeNull) {
    const pk = distinct(of('pixKey'), (x) => x.seed.pixKey);
    out.pixKeys = pk.values;
    out.pixKeyHasNull = pk.hasNull;
  }
  return out;
}

function dominantCurrency(rows: Row[]): string {
  const counts = new Map<string, number>();
  for (const { r } of rows) counts.set(r.currency ?? 'BRL', (counts.get(r.currency ?? 'BRL') ?? 0) + 1);
  let best = 'BRL';
  let max = -1;
  counts.forEach((n, cur) => {
    if (n > max) {
      max = n;
      best = cur;
    }
  });
  return best;
}

export function summarize(rows: Row[], fallbackCurrency = 'BRL'): RecordsSummary {
  let icCount = 0;
  let icValue = 0;
  let paidCount = 0;
  let paidValue = 0;
  let paidFunnelCount = 0;
  for (const row of rows) {
    const v = row.valueNum ?? 0;
    if (row.r.event === 'paid') {
      paidCount++;
      paidValue += v;
      if (!row.seed.synthetic) paidFunnelCount++;
    } else if (row.r.event === 'initiate_checkout') {
      icCount++;
      icValue += v;
    }
  }
  const currency = rows.length ? dominantCurrency(rows) : fallbackCurrency;
  return {
    icCount,
    icValue: Math.round(icValue * 100) / 100,
    paidCount,
    paidValue: Math.round(paidValue * 100) / 100,
    paidFunnelCount,
    currency,
    brlRate: currency === 'USD' ? USD_BRL : null,
  };
}

export function breakdown(rows: Row[]): PaidBreakdownSummary {
  const b: PaidBreakdownSummary = {
    paidTotal: 0,
    paidValueCents: 0,
    directPixCount: 0,
    directPixValueCents: 0,
    feeCoveredCount: 0,
    feeCoveredValueCents: 0,
    recurringCount: 0,
    recurringValueCents: 0,
    feeValueCents: 0,
  };
  for (const { r, valueNum } of rows) {
    if (r.event !== 'paid') continue;
    const cents = Math.round((valueNum ?? 0) * 100);
    b.paidTotal++;
    b.paidValueCents += cents;
    if (r.leadId.startsWith('direct_')) {
      b.directPixCount++;
      b.directPixValueCents += cents;
    }
    if (r.feeCovered === true) {
      b.feeCoveredCount++;
      b.feeCoveredValueCents += cents;
    }
    if (RECURRING_GATEWAYS.includes((r.gateway ?? '') as (typeof RECURRING_GATEWAYS)[number])) {
      b.recurringCount++;
      b.recurringValueCents += cents;
    }
  }
  b.feeValueCents = b.feeCoveredCount * 499;
  return b;
}

/** "Onde o Pix parou": só não pagos que chegaram a gerar o Pix; conta no estágio mais avançado. */
export function dropoff(rows: Row[]): FunnelDropoffSummary {
  const d: FunnelDropoffSummary = { neverCopied: 0, copiedStayed: 0, leftPending: 0, cameBackUnpaid: 0, total: 0 };
  for (const { r } of rows) {
    if (r.event === 'paid' || !r.funnelEvents?.length) continue;
    const names = new Set(r.funnelEvents.map((e) => e.event));
    if (!names.has('pix_generated')) continue;
    d.total++;
    if (names.has('payment_pending') || names.has('page_visible')) d.cameBackUnpaid++;
    else if (names.has('page_hidden')) d.leftPending++;
    else if (names.has('pix_copied')) d.copiedStayed++;
    else d.neverCopied++;
  }
  return d;
}

export function sortRows(rows: Row[], orderBy?: string | null, orderDir?: string | null): Row[] {
  const dir = orderDir === 'asc' ? 1 : -1;
  const key = (row: Row): number => {
    if (orderBy === 'amount') return row.valueNum ?? -Infinity;
    if (orderBy === 'paidAt') return row.r.paidAt ? wallToInstant(row.r.paidAt) : -Infinity;
    return row.seed.createdAt;
  };
  return [...rows].sort((a, b) => (key(a) - key(b)) * dir || b.seed.createdAt - a.seed.createdAt);
}

/** Série temporal por `data` (a mesma coluna dos KPIs), com buckets vazios preenchidos. */
export function stats(
  rows: Row[],
  bucket: 'hour' | 'day',
  window: { from: string | null | undefined; to: string | null | undefined },
  groupBy?: string | null,
): RecordsStats {
  const keyOf = (instant: number) => {
    const w = spWall(instant);
    return bucket === 'hour' ? `${ymd(w)} ${String(w.getUTCHours()).padStart(2, '0')}:00:00` : ymd(w);
  };
  const series = new Map<string, StatsPoint>();
  // Preenche todos os buckets da janela (até agora).
  const [fromMs, toMs] = windowInstants(window.from, window.to);
  const start = fromMs ?? rows.reduce((min, x) => Math.min(min, x.seed.createdAt), now());
  const end = Math.min(toMs ?? now(), now());
  let cursor = parseWall(bucket === 'hour' ? keyOf(start) : keyOf(start));
  const endKey = keyOf(end);
  for (let guard = 0; guard < 2000; guard++) {
    const k = bucket === 'hour' ? ymdHms(cursor) : ymd(cursor);
    series.set(k, { t: k, icCount: 0, paidCount: 0, paidFunnelCount: 0, paidValue: 0 });
    if (k >= endKey) break;
    cursor = bucket === 'hour' ? addHours(cursor, 1) : addDays(cursor, 1);
  }
  const groups = new Map<string | null, StatsGroup>();
  const groupKey = (row: Row): string | null => {
    switch (groupBy) {
      case 'campaign':
        return campaignOf(row.r);
      case 'gateway':
        return row.r.gateway;
      case 'domain':
        return row.seed.domain;
      case 'slug':
        return row.seed.pageSlug;
      default:
        return null;
    }
  };
  for (const row of rows) {
    const k = keyOf(row.seed.createdAt);
    const point = series.get(k) ?? { t: k, icCount: 0, paidCount: 0, paidFunnelCount: 0, paidValue: 0 };
    series.set(k, point);
    const paid = row.r.event === 'paid';
    if (paid) {
      point.paidCount++;
      point.paidValue += row.valueNum ?? 0;
      if (!row.seed.synthetic) point.paidFunnelCount++;
    } else if (row.r.event === 'initiate_checkout') {
      point.icCount++;
    }
    if (groupBy) {
      const gk = groupKey(row);
      const g = groups.get(gk) ?? { key: gk, icCount: 0, paidCount: 0, paidFunnelCount: 0, paidValue: 0 };
      if (paid) {
        g.paidCount++;
        g.paidValue += row.valueNum ?? 0;
        if (!row.seed.synthetic) g.paidFunnelCount++;
      } else if (row.r.event === 'initiate_checkout') g.icCount++;
      groups.set(gk, g);
    }
  }
  const points = [...series.values()].sort((a, b) => a.t.localeCompare(b.t));
  points.forEach((p) => (p.paidValue = Math.round(p.paidValue * 100) / 100));
  const groupList = [...groups.values()]
    .map((g) => ({ ...g, paidValue: Math.round(g.paidValue * 100) / 100 }))
    .sort((a, b) => b.paidValue - a.paidValue);
  return { bucket, currency: rows.length ? dominantCurrency(rows) : 'BRL', series: points, groups: groupList };
}
