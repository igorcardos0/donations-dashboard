import type { ClarityEventStat, ClarityGroupRow, ClarityKpis, ClarityPageSort } from '@core/models';
import { intBetween, rngFor, type Rng } from '../util';

/** Integração Clarity de um projeto (espelha funnel_clarity_configs + clarity_api_calls). */
export interface MockClarity {
  projectId: string;
  tokenHint: string;
  isActive: boolean;
  dailyCallBudget: number;
  /** Dia UTC → chamadas usadas (o Clarity conta a cota por dia UTC). */
  calls: Record<string, number>;
  /** Dias de coleta (SP), mais recente primeiro. */
  dates: string[];
}

export interface ClarityDay {
  kpis: ClarityKpis;
  devices: ClarityGroupRow[];
  sources: ClarityGroupRow[];
  pages: ClarityGroupRow[];
}

/** Caminhos do site de doação; `bias` > 1 = página com mais atrito (para a demo ter o que mostrar). */
const PATHS: readonly (readonly [path: string, share: number, bias: number])[] = [
  ['/', 0.28, 0.8],
  ['/doar', 0.22, 1],
  ['/doar/cartao', 0.1, 4],
  ['/doar/pix', 0.12, 0.9],
  ['/obrigado', 0.06, 0.4],
  ['/historia/luna', 0.07, 1.1],
  ['/historia/thor', 0.05, 1.4],
  ['/campanha/inverno', 0.05, 1.8],
  ['/transparencia', 0.02, 0.7],
  ['/contato', 0.012, 0.9],
  ['/sobre', 0.006, 0.6],
];

const DEVICES: readonly (readonly [string, number, number])[] = [
  ['Mobile', 0.76, 1.25],
  ['PC', 0.21, 0.7],
  ['Tablet', 0.03, 1],
];

const SOURCES: readonly (readonly [source: string, medium: string, campaign: string, share: number, bias: number])[] = [
  ['facebook', 'paid', 'luna-cirurgia', 0.34, 1.2],
  ['instagram', 'paid', 'luna-cirurgia', 0.18, 1.1],
  ['facebook', 'paid', 'inverno-2026', 0.14, 1.6],
  ['direct', '(none)', '(none)', 0.12, 0.6],
  ['google', 'organic', '(none)', 0.08, 0.7],
  ['whatsapp', 'social', 'grupo-doadores', 0.07, 0.8],
  ['email', 'newsletter', 'setembro', 0.04, 0.5],
  ['tiktok', 'paid', 'thor-resgate', 0.03, 1.4],
];

/** Médias de referência (% das sessões com o evento). */
const BASE = { dead: 11, rage: 2.2, quickback: 6, scriptError: 1.2, errorClick: 0.7, excessiveScroll: 4 };

function eventStat(rng: Rng, sessions: number, basePct: number, bias: number): ClarityEventStat {
  const pct = Math.min(95, basePct * bias * (0.7 + rng() * 0.6));
  const withEvent = (sessions * pct) / 100;
  return { events: Math.round(withEvent * (1.2 + rng() * 1.8)), sessions: withEvent, sessionsPct: pct };
}

function groupRow(rng: Rng, labels: Record<string, string>, sessions: number, bias: number): ClarityGroupRow {
  return {
    key: Object.values(labels).join(' | '),
    labels,
    sessions,
    dead: eventStat(rng, sessions, BASE.dead, bias),
    rage: eventStat(rng, sessions, BASE.rage, bias),
    quickback: eventStat(rng, sessions, BASE.quickback, bias),
    scriptError: eventStat(rng, sessions, BASE.scriptError, bias),
    errorClick: eventStat(rng, sessions, BASE.errorClick, bias),
    scrollDepth: Math.min(100, 38 + rng() * 30 / bias),
    engagementTime: 25 + rng() * 70 / bias,
  };
}

function totalStat(rows: ClarityGroupRow[], k: 'dead' | 'rage' | 'quickback' | 'scriptError' | 'errorClick', sessions: number): ClarityEventStat {
  const withEvent = rows.reduce((a, r) => a + (r[k].sessions ?? 0), 0);
  return { events: rows.reduce((a, r) => a + (r[k].events ?? 0), 0), sessions: withEvent, sessionsPct: sessions ? (withEvent / sessions) * 100 : null };
}

function weighted(rows: ClarityGroupRow[], k: 'scrollDepth' | 'engagementTime'): number | null {
  const w = rows.reduce((a, r) => a + (r.sessions ?? 0), 0);
  return w ? rows.reduce((a, r) => a + (r[k] ?? 0) * (r.sessions ?? 0), 0) / w : null;
}

/** Um dia de coleta (janela de 24 h), determinístico por projeto + dia. */
export function clarityDay(slug: string, date: string, host: string): ClarityDay {
  const rng = rngFor(`clarity:${slug}:${date}`);
  const total = slug === 'patas-do-sol' ? intBetween(rng, 3200, 4600) : intBetween(rng, 700, 1300);
  const devices = DEVICES.map(([d, share, bias]) => groupRow(rng, { Device: d }, Math.round(total * share), bias));
  const sessions = devices.reduce((a, r) => a + (r.sessions ?? 0), 0);
  const kpis: ClarityKpis = {
    sessions,
    botSessions: Math.round(sessions * (0.02 + rng() * 0.04)),
    users: Math.round(sessions * (0.78 + rng() * 0.1)),
    pagesPerSession: 1.4 + rng() * 0.8,
    scrollDepth: weighted(devices, 'scrollDepth'),
    engagementTime: weighted(devices, 'engagementTime'),
    dead: totalStat(devices, 'dead', sessions),
    rage: totalStat(devices, 'rage', sessions),
    quickback: totalStat(devices, 'quickback', sessions),
    scriptError: totalStat(devices, 'scriptError', sessions),
    errorClick: totalStat(devices, 'errorClick', sessions),
    excessiveScroll: eventStat(rng, sessions, BASE.excessiveScroll, 1),
  };
  const sources = SOURCES.map(([s, m, c, share, bias]) =>
    groupRow(rng, { Source: s, Medium: m, Campaign: c }, Math.round(total * share * (0.8 + rng() * 0.4)), bias),
  ).sort((a, b) => (b.sessions ?? 0) - (a.sessions ?? 0));
  // Como no backend: URL normalizada (origem + caminho, sem query string).
  const pages = PATHS.map(([p, share, bias]) => groupRow(rng, { URL: `https://${host}${p}` }, Math.round(total * share * (0.85 + rng() * 0.3)), bias));
  return { kpis, devices, sources, pages };
}

/** Igual a rankPages do backend (clarity.metrics.ts). */
export function rankPages(groups: ClarityGroupRow[], opts: { minSessions: number; sort: ClarityPageSort; limit: number }): ClarityGroupRow[] {
  const rate = (g: ClarityGroupRow): number => {
    if (opts.sort === 'sessions') return g.sessions ?? 0;
    const s = opts.sort === 'errors' ? null : g[opts.sort];
    if (s) return g.sessions && s.sessions !== null ? s.sessions / g.sessions : -1;
    const errs = (g.scriptError.sessions ?? 0) + (g.errorClick.sessions ?? 0);
    return g.sessions ? errs / g.sessions : -1;
  };
  return groups
    .filter((g) => (g.sessions ?? 0) >= opts.minSessions)
    .sort((a, b) => rate(b) - rate(a) || (b.sessions ?? 0) - (a.sessions ?? 0))
    .slice(0, opts.limit);
}
