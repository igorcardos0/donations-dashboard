import type { IshLunaRecord, RecordsQueryParams, SendStatus } from '@core/models';
import { spWall } from '@domain/dates';
import { recordValue } from '@domain/money';
import { isConfirmedPaid, isSent, pageParts } from '@domain/record-rules';
import { db } from '../db/db';
import { now } from '../db/clock';
import { materialize } from '../generator/records';
import { applyFilters, breakdown, collect, dropoff, facets, sortRows, stats, summarize } from '../engine/records';
import { fail, ok, route, type Ctx } from '../http';

const RECORDS_PERM = ['abrigos.view', 'registros.view'];
const wallNow = () => spWall(now()).toISOString();

function currentRecord(slug: string, leadId: string): IshLunaRecord | null {
  const seed = db.findSeed(slug, leadId);
  if (!seed) return null;
  const patch = db.patchesFor(slug)[leadId];
  if (patch?.deleted) return null;
  return materialize(seed, now(), patch);
}

function queryResult(ctx: Ctx) {
  const p = (ctx.body ?? {}) as RecordsQueryParams;
  const all = collect(ctx.funnel.slug, p);
  const filtered = sortRows(applyFilters(all, p), p.orderBy, p.orderDir);
  const page = Math.max(1, Number(p.page) || 1);
  const pageSize = Math.min(500, Math.max(1, Number(p.pageSize) || 50));
  const currency = ctx.funnel.donationRegionUs ? 'USD' : 'BRL';
  return {
    total: filtered.length,
    summary: summarize(filtered, currency),
    paidBreakdown: breakdown(filtered),
    ...(p.includeFunnel ? { funnelDropoff: dropoff(filtered) } : {}),
    ...(p.includeFacets ? facets(all, p) : {}),
    records: filtered.slice((page - 1) * pageSize, page * pageSize).map((x) => x.r),
  };
}

function dispatch(slug: string, leadId: string, domain: string) {
  const record = currentRecord(slug, leadId);
  const funnel = db.funnelBySlug(slug)!;
  if (!record) return null;
  const domainCfg = (db.state.domainConfigs[slug] ?? []).find((c) => c.domain === domain);
  const utmifyOn = domainCfg ? domainCfg.utmifyEnabled : funnel.utmifyEnabled;
  const capiOn = domainCfg ? domainCfg.capiEnabled : funnel.capiEnabled;
  const patch: Partial<IshLunaRecord> = {};
  let utmify: SendStatus;
  if (record.utmifySentAt) utmify = 'already';
  else if (!utmifyOn) utmify = 'skipped';
  else if (db.settings.utmifyFailure) utmify = 'failed';
  else {
    utmify = 'sent';
    patch.utmifySentAt = wallNow();
  }
  let capi: SendStatus;
  if (record.capiSentAt) capi = 'already';
  else if (!capiOn) capi = 'skipped';
  else {
    capi = 'sent';
    patch.capiSentAt = wallNow();
  }
  if (Object.keys(patch).length) db.patchRecord(slug, leadId, { ...patch, updatedAt: wallNow() });
  return { domain, utmify, capi };
}

export const recordHandlers = () => [
  route('post', '/funnels/:slug/records/query', { perm: RECORDS_PERM, scope: 'slug' }, (ctx) => ok(queryResult(ctx))),

  route('post', '/funnels/:slug/records/facets', { perm: RECORDS_PERM, scope: 'slug' }, (ctx) => {
    const p = (ctx.body ?? {}) as RecordsQueryParams;
    return ok(facets(collect(ctx.funnel.slug, p), p));
  }),

  route('post', '/funnels/:slug/records/stats', { perm: RECORDS_PERM, scope: 'slug' }, (ctx) => {
    const p = (ctx.body ?? {}) as RecordsQueryParams & { bucket?: 'hour' | 'day'; groupBy?: string | null };
    const rows = applyFilters(collect(ctx.funnel.slug, p), p);
    return ok(stats(rows, p.bucket === 'hour' ? 'hour' : 'day', { from: p.dataFrom, to: p.dataTo }, p.groupBy));
  }),

  route('get', '/funnels/:slug/records', { perm: RECORDS_PERM, scope: 'slug' }, (ctx) => {
    const limit = Math.min(5000, Number(ctx.url.searchParams.get('limit')) || 5000);
    const rows = sortRows(collect(ctx.funnel.slug, {}));
    return ok({ funnel: ctx.funnel, total: rows.length, records: rows.slice(0, limit).map((x) => x.r) });
  }),

  route('post', '/funnels/:slug/records/mark-payment', { perm: RECORDS_PERM, scope: 'slug' }, ({ funnel, body }) => {
    const leadId = String(body?.leadId ?? '');
    const amount = Number(body?.amount);
    if (!leadId || !Number.isFinite(amount) || amount <= 0) return fail(400, 'Informe um valor maior que zero.');
    const record = currentRecord(funnel.slug, leadId);
    if (!record) return fail(404, 'Registro não encontrado.');
    if (isSent(record)) return fail(409, 'Este registro já foi enviado e não pode ser alterado.');
    const phone = body?.phone ? String(body.phone).replace(/\D/g, '') : record.phone;
    db.patchRecord(funnel.slug, leadId, {
      event: 'paid',
      amount: amount.toFixed(2),
      amountCents: Math.round(amount * 100),
      phone: phone || null,
      paidAt: wallNow(),
      matchSource: record.matchSource ?? 'lead_id',
      updatedAt: wallNow(),
    });
    return ok({ record: currentRecord(funnel.slug, leadId) });
  }),

  route('post', '/funnels/:slug/records/update-fields', { perm: RECORDS_PERM, scope: 'slug' }, ({ funnel, body }) => {
    const leadId = String(body?.leadId ?? '');
    const record = currentRecord(funnel.slug, leadId);
    if (!record) return fail(404, 'Registro não encontrado.');
    if (isSent(record)) return fail(409, 'Já enviado para Utmify/Meta — não é possível alterar.');
    const patch: Partial<IshLunaRecord> = { updatedAt: wallNow() };
    if (body?.amount !== undefined) {
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) return fail(400, 'Valor inválido.');
      patch.amount = amount.toFixed(2);
      patch.amountCents = Math.round(amount * 100);
    }
    if (body?.phone !== undefined) patch.phone = body.phone ? String(body.phone).replace(/\D/g, '') : null;
    db.patchRecord(funnel.slug, leadId, patch);
    return ok({ record: currentRecord(funnel.slug, leadId) });
  }),

  route('post', '/funnels/:slug/records/dispatch', { perm: RECORDS_PERM, scope: 'slug' }, ({ funnel, body }) => {
    const leadId = String(body?.leadId ?? '');
    const record = currentRecord(funnel.slug, leadId);
    if (!record) return fail(404, 'Registro não encontrado.');
    if (!isConfirmedPaid(record) && recordValue(record) == null) return fail(400, 'Registro ainda não está pago.');
    if (record.event !== 'paid') return fail(400, 'Registro ainda não está pago.');
    const domain = pageParts(record.pageUrl).domain ?? '(sem domínio)';
    const result = dispatch(funnel.slug, leadId, domain);
    return result ? ok(result) : fail(404, 'Registro não encontrado.');
  }),

  route('post', '/funnels/:slug/records/delete', { perm: RECORDS_PERM, scope: 'slug' }, ({ funnel, body }) => {
    const ids: string[] = Array.isArray(body?.leadIds) ? body.leadIds.map(String) : [];
    for (const id of ids) db.patchRecord(funnel.slug, id, { deleted: true });
    db.state.liveSeeds[funnel.slug] = (db.state.liveSeeds[funnel.slug] ?? []).filter((s) => !ids.includes(s.base.leadId));
    db.save();
    return ok({ deleted: ids.length });
  }),

  // ----- Configuração de envio por domínio e por página -----
  route('get', '/funnels/:slug/campaign-domains', { perm: 'abrigos.view', scope: 'slug' }, ({ funnel }) => {
    const rows = collect(funnel.slug, {});
    const domains = [...new Set(rows.map((x) => x.seed.domain).filter((d): d is string => !!d))].sort();
    return ok({ domains });
  }),
  route('get', '/funnels/:slug/domain-configs', { perm: 'abrigos.view', scope: 'slug' }, ({ funnel }) =>
    ok({ configs: db.state.domainConfigs[funnel.slug] ?? [] }),
  ),
  route('put', '/funnels/:slug/domain-configs', { perm: 'abrigos.edit', scope: 'slug' }, ({ funnel, body }) => {
    db.state.domainConfigs[funnel.slug] = Array.isArray(body?.configs) ? body.configs : [];
    db.save();
    return ok({ configs: db.state.domainConfigs[funnel.slug] });
  }),
  route('get', '/funnels/:slug/page-domains', { perm: 'abrigos.view', scope: 'slug' }, ({ funnel }) => {
    const rows = collect(funnel.slug, {});
    const set = new Set<string>();
    let hasNull = false;
    rows.forEach((x) => (x.seed.domain ? set.add(x.seed.domain) : (hasNull = true)));
    return ok({ domains: [...set].sort(), hasNull });
  }),
  route('get', '/funnels/:slug/page-slugs', { perm: 'abrigos.view', scope: 'slug' }, ({ funnel, url }) => {
    const domain = url.searchParams.get('domain');
    const rows = collect(funnel.slug, {}).filter((x) => !domain || x.seed.domain === domain);
    const set = new Set<string>();
    let hasNull = false;
    rows.forEach((x) => (x.seed.pageSlug ? set.add(x.seed.pageSlug) : (hasNull = true)));
    return ok({ slugs: [...set].sort(), hasNull });
  }),
  route('get', '/funnels/:slug/slug-configs', { perm: 'abrigos.view', scope: 'slug' }, ({ funnel, url }) => {
    const domain = url.searchParams.get('domain');
    const byDomain = db.state.slugConfigs[funnel.slug] ?? {};
    const configs = domain != null ? (byDomain[domain] ?? []) : Object.values(byDomain).flat();
    return ok({ configs });
  }),
  route('put', '/funnels/:slug/slug-configs', { perm: 'abrigos.edit', scope: 'slug' }, ({ funnel, body }) => {
    const domain = String(body?.domain ?? '');
    const byDomain = (db.state.slugConfigs[funnel.slug] ??= {});
    // Substitui tudo DAQUELE domínio: o que não veio é apagado (mesma regra do backend).
    byDomain[domain] = Array.isArray(body?.configs) ? body.configs.map((c: Record<string, unknown>) => ({ ...c, pageDomain: domain })) : [];
    db.save();
    return ok({ configs: byDomain[domain] });
  }),
];
