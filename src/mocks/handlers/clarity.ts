import type { ClarityConfig, ClarityPageSort, ClaritySyncResult, Funnel } from '@core/models';
import { todaySp } from '@domain/dates';
import { now } from '../db/clock';
import { db } from '../db/db';
import { clarityDay, rankPages, type MockClarity } from '../engine/clarity';
import { fail, failIssues, ok, route, visibleFunnels } from '../http';

/** Igual ao SYNC_PLANS do backend: 3 chamadas por coleta. */
const PLANS = ['URL', 'Device', 'Source|Medium|Campaign'];
const SORTS: ClarityPageSort[] = ['rage', 'dead', 'quickback', 'errors', 'sessions'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const utcDay = () => new Date(now()).toISOString().slice(0, 10);
const host = (f: Funnel) => `${f.slug}.example.org`;

function config(c: MockClarity | undefined): ClarityConfig {
  if (!c) return { configured: false };
  return {
    configured: true,
    projectId: c.projectId,
    tokenHint: c.tokenHint,
    isActive: c.isActive,
    dailyCallBudget: c.dailyCallBudget,
    callsToday: c.calls[utcDay()] ?? 0,
    lastSnapshotDate: c.dates[0] ?? null,
  };
}

/** Coleta mais recente até `date` (como latestDate no backend). */
function snapshotDate(c: MockClarity, date: string | null): string | null {
  return c.dates.find((d) => !date || d <= date) ?? null;
}

/** Leitura: só janela de 1 dia no painel (o backend aceita 1–3). */
function readQuery(url: URL): { date: string | null } | Response {
  const days = url.searchParams.get('days');
  const date = url.searchParams.get('date');
  if (days && days !== '1') return failIssues('O painel só coleta a janela de 1 dia.', ['days']);
  if (date && !DATE.test(date)) return failIssues('Data inválida (use AAAA-MM-DD).', ['date']);
  return { date };
}

export const clarityHandlers = () => [
  route('get', '/clarity/projects', { perm: 'clarity.view' }, ({ user }) =>
    ok({
      projects: visibleFunnels(user)
        .filter((f) => f.isActive && db.state.clarity[f.slug]?.isActive)
        .map((f) => ({ slug: f.slug, name: f.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }),
  ),

  route('get', '/clarity/:slug/config', { perm: 'clarity.view', scope: 'slug' }, ({ funnel }) => ok({ config: config(db.state.clarity[funnel.slug]) })),

  route('get', '/clarity/:slug/summary', { perm: 'clarity.view', scope: 'slug' }, ({ funnel, url }) => {
    const c = db.state.clarity[funnel.slug];
    if (!c) return ok({ configured: false });
    const q = readQuery(url);
    if (q instanceof Response) return q;
    const date = snapshotDate(c, q.date);
    const day = date ? clarityDay(funnel.slug, date, host(funnel)) : null;
    return ok({
      configured: true,
      config: config(c),
      windowDays: 1,
      snapshotDate: date,
      availableDates: c.dates.slice(0, 30),
      hasData: !!day,
      truncated: [],
      kpis: day?.kpis ?? null,
      devices: day?.devices ?? [],
      sources: day?.sources ?? [],
    });
  }),

  route('get', '/clarity/:slug/pages', { perm: 'clarity.view', scope: 'slug' }, ({ funnel, url }) => {
    const c = db.state.clarity[funnel.slug];
    if (!c) return ok({ configured: false, pages: [] });
    const q = readQuery(url);
    if (q instanceof Response) return q;
    const sort = (url.searchParams.get('sort') ?? 'rage') as ClarityPageSort;
    if (!SORTS.includes(sort)) return failIssues('Ordenação inválida.', ['sort']);
    const minSessions = Number(url.searchParams.get('minSessions') ?? 20);
    const limit = Number(url.searchParams.get('limit') ?? 50);
    if (!Number.isInteger(minSessions) || minSessions < 1) return failIssues('Mínimo de sessões inválido.', ['minSessions']);
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) return failIssues('Limite inválido (1 a 200).', ['limit']);
    const date = snapshotDate(c, q.date);
    const groups = date ? clarityDay(funnel.slug, date, host(funnel)).pages : [];
    return ok({
      configured: true,
      windowDays: 1,
      snapshotDate: date,
      minSessions,
      totalUrls: groups.length,
      truncated: false,
      pages: rankPages(groups, { minSessions, sort, limit }),
    });
  }),

  route('put', '/clarity/:slug/config', { perm: 'clarity.edit', scope: 'slug' }, ({ funnel, body }) => {
    const b = (body ?? {}) as { projectId?: unknown; token?: unknown; isActive?: unknown; dailyCallBudget?: unknown };
    const projectId = String(b.projectId ?? '').trim();
    if (!/^[A-Za-z0-9]{4,32}$/.test(projectId)) return failIssues('ID do projeto Clarity inválido (letras e números).', ['projectId']);
    const token = b.token === undefined ? undefined : String(b.token).trim();
    if (token !== undefined && token.length < 20) return failIssues('Token muito curto — confira o token do Data Export.', ['token']);
    if (token !== undefined && !/^[\x21-\x7e]+$/.test(token)) return failIssues('Token inválido (sem espaços ou quebras de linha).', ['token']);
    const budget = b.dailyCallBudget;
    if (budget !== undefined && (!Number.isInteger(budget) || (budget as number) < 1 || (budget as number) > 10)) {
      return failIssues('Teto diário entre 1 e 10.', ['dailyCallBudget']);
    }
    const existing = db.state.clarity[funnel.slug];
    if (!existing && !token) return fail(422, 'Informe o token do Clarity no primeiro cadastro.', 'TOKEN_REQUIRED');
    db.state.clarity[funnel.slug] = {
      projectId,
      tokenHint: token ? token.slice(-4) : existing!.tokenHint,
      isActive: typeof b.isActive === 'boolean' ? b.isActive : (existing?.isActive ?? true),
      dailyCallBudget: (budget as number | undefined) ?? existing?.dailyCallBudget ?? 10,
      calls: existing?.calls ?? {},
      dates: existing?.dates ?? [],
    };
    db.save();
    return ok({ config: config(db.state.clarity[funnel.slug]) });
  }),

  route('post', '/clarity/:slug/sync', { perm: 'clarity.sync', scope: 'slug' }, ({ funnel, body }) => {
    const c = db.state.clarity[funnel.slug];
    if (!c) return fail(404, 'O Clarity não está configurado neste projeto.', 'CLARITY_NOT_CONFIGURED');
    const dryRun = (body as { dryRun?: unknown } | null)?.dryRun === true;
    const today = todaySp(now());
    const result: ClaritySyncResult = { slug: funnel.slug, snapshotDate: today, windowDays: 1, dryRun, plans: [] };
    if (!c.isActive) {
      result.plans.push({ dimensions: '*', status: 'skipped', message: 'Integração desativada.' });
      return ok({ warning: null, result });
    }
    let collected = false;
    for (const dims of PLANS) {
      if (dryRun) {
        result.plans.push({ dimensions: dims, status: 'dry-run', message: 'Faria 1 chamada.' });
        continue;
      }
      const used = c.calls[utcDay()] ?? 0;
      if (used >= c.dailyCallBudget) {
        result.plans.push({ dimensions: dims, status: 'budget', message: 'Teto diário de chamadas atingido.' });
        continue;
      }
      c.calls[utcDay()] = used + 1;
      collected = true;
      result.plans.push({ dimensions: dims, status: 'ok', metrics: 9, rows: dims === 'URL' ? 11 : 8 });
    }
    if (collected && !c.dates.includes(today)) c.dates = [today, ...c.dates].sort().reverse();
    db.save();
    return ok({ warning: dryRun ? null : 'Esta coleta consumiu cota diária da API do Clarity.', result });
  }),
];
