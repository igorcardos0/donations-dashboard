import type { UaMetrics, UaMetricsParams } from '@core/models';
import { now } from '../db/clock';
import { applyFilters, collect } from '../engine/records';
import { computeUaMetrics } from '../engine/ua-metrics';
import { failIssues, ok, route } from '../http';

const CACHE_TTL_MS = 5 * 60_000;
const DATE = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/;
const cache = new Map<string, { at: number; value: UaMetrics }>();

/** POST /funnels/:slug/metrics/user-agent — igual ao metrics.controller do backend (cache de 5 min). */
export const metricsHandlers = () => [
  route('post', '/funnels/:slug/metrics/user-agent', { perm: 'metricas.view', scope: 'slug' }, ({ funnel, body }) => {
    const p = (body ?? {}) as UaMetricsParams;
    if ((p.dataFrom && !DATE.test(p.dataFrom)) || (p.dataTo && !DATE.test(p.dataTo))) return failIssues('Data inválida (use AAAA-MM-DD).', ['dataFrom']);
    if ((p.campaignIn?.length ?? 0) > 2000) return failIssues('Campanhas demais no filtro.', ['campaignIn']);
    const key = `${funnel.slug}:${JSON.stringify({
      dataFrom: p.dataFrom ?? null,
      dataTo: p.dataTo ?? null,
      campaignIn: p.campaignIn ?? null,
      campaignIncludeNull: p.campaignIncludeNull ?? false,
    })}`;
    const hit = cache.get(key);
    if (!p.refresh && hit && now() - hit.at < CACHE_TTL_MS) return ok({ metrics: { ...hit.value, cached: true } });

    const started = performance.now();
    const campaigns = (p.campaignIn ?? []).filter(Boolean);
    const rows = applyFilters(collect(funnel.slug, p), {
      campaignIn: campaigns.length ? campaigns : null,
      campaignIncludeNull: p.campaignIncludeNull ?? false,
    }).map(({ r }) => ({
      ua: r.userAgent,
      paid: r.event === 'paid',
      cents: r.amountCents ?? Math.round(Number(r.amount ?? 0) * 100),
      currency: (r.currency ?? 'BRL').toUpperCase(),
    }));
    const value: UaMetrics = {
      ...computeUaMetrics(rows, { slug: funnel.slug, name: funnel.name }),
      generatedAt: new Date(now()).toISOString(),
      // Tempo "de banco" simulado: o real varre a tabela inteira.
      elapsedMs: Math.round(performance.now() - started + 400 + rows.length / 20),
      cached: false,
    };
    cache.set(key, { at: now(), value });
    return ok({ metrics: value });
  }),
];
