import type { SentinelLaunch } from '@core/models';
import { now } from '../db/clock';
import { db } from '../db/db';
import { advanceMockLaunch, mockChecks } from '../engine/sentinel';
import { PROFILES } from '../generator/profiles';
import { canSeeFunnel, fail, failIssues, ok, route, visibleFunnels } from '../http';
import type { MockUser } from '../seed/users';

/** Igual a safeMonitorUrl + normalizePageUrl do backend (src/sentinel). */
function normalize(raw: string): { url: string; domain: string; slug: string } | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (u.protocol !== 'https:' || !host.includes('.') || host === 'localhost' || /^\d+(\.\d+){3}$/.test(host)) return null;
  const path = u.pathname.replace(/\/+$/, '');
  return { url: `${u.origin}${path || '/'}`, domain: host, slug: (path.split('/').filter(Boolean)[0] ?? '').toLowerCase() };
}

function allowedSlugs(user: MockUser): Set<string> {
  return new Set(visibleFunnels(user).map((f) => f.slug));
}

/** Mesma regra do backend: sem linha global vale o padrão; projeto sem linha entra ligado. */
function masterOn(): boolean {
  return db.state.sentinel.settings.global ?? true;
}
function watchedFor(slug: string): boolean {
  return masterOn() && (db.state.sentinel.settings.projects[slug] ?? true);
}

function settingsDto(user: MockUser) {
  const s = db.state.sentinel.settings;
  const allowed = allowedSlugs(user);
  return {
    settings: {
      lockedOff: false,
      global: { enabled: masterOn(), fromEnv: s.global === null, updatedBy: s.updatedBy, updatedAt: s.updatedAt },
      projects: Object.entries(s.projects)
        .filter(([slug]) => user.isAdmin || allowed.has(slug))
        .map(([slug, enabled]) => ({ slug, enabled, updatedBy: s.updatedBy, updatedAt: s.updatedAt })),
    },
    canEditGlobal: user.isAdmin,
  };
}

function withLastCheck(l: SentinelLaunch): SentinelLaunch {
  advanceMockLaunch(l, now());
  return { ...l, lastCheck: mockChecks(l, now(), 1)[0] ?? null };
}

export const sentinelHandlers = () => [
  route('get', '/sentinel/status', { perm: 'alertas.view' }, ({ user }) => {
    const s = db.state.sentinel;
    const projects = visibleFunnels(user)
      .filter((f) => f.isActive)
      .map((f) => {
        const open = s.alerts.filter((a) => a.slug === f.slug && a.status === 'open');
        const critical = open.filter((a) => a.severity === 'critical').length;
        return {
          slug: f.slug,
          name: f.name,
          level: critical ? 'critical' : open.length ? 'warning' : 'ok',
          openAlerts: open.length,
          watching: s.launches.filter((l) => l.slug === f.slug && l.status === 'watching').length,
          watched: watchedFor(f.slug),
        };
      });
    return ok({ enabled: masterOn(), projects, api: user.isAdmin ? { level: 'ok' } : null });
  }),

  route('get', '/sentinel/settings', { perm: 'alertas.view' }, ({ user }) => ok(settingsDto(user))),

  route('put', '/sentinel/settings/:slug', { perm: 'alertas.edit' }, ({ user, params, body }) => {
    const enabled = (body as { enabled?: unknown } | null)?.enabled;
    if (typeof enabled !== 'boolean') return failIssues('Informe se a Sentinela fica ligada.', ['enabled']);
    const slug = String(params['slug']);
    const s = db.state.sentinel.settings;
    if (slug === '*') {
      if (!user.isAdmin) return fail(403, 'Só um administrador liga ou desliga a Sentinela inteira.', 'FORBIDDEN');
      s.global = enabled;
    } else {
      const funnel = db.state.funnels.find((f) => f.slug === slug);
      if (!funnel || !canSeeFunnel(user, funnel)) return fail(404, 'Projeto não encontrado.', 'FUNNEL_NOT_FOUND');
      s.projects[slug] = enabled;
    }
    s.updatedBy = user.email;
    s.updatedAt = new Date(now()).toISOString();
    db.save();
    return ok(settingsDto(user));
  }),

  route('get', '/sentinel/alerts', { perm: 'alertas.view' }, ({ user, url }) => {
    const slug = url.searchParams.get('slug');
    const status = url.searchParams.get('status') ?? 'open';
    const launchId = url.searchParams.get('launchId');
    const allowed = allowedSlugs(user);
    if (slug && !allowed.has(slug)) return fail(404, 'Projeto não encontrado.', 'FUNNEL_NOT_FOUND');
    if (!['open', 'resolved', 'all'].includes(status)) return failIssues('Status inválido.', ['status']);
    const alerts = db.state.sentinel.alerts
      .filter((a) => allowed.has(a.slug) && (!slug || a.slug === slug))
      .filter((a) => status === 'all' || a.status === status)
      .filter((a) => !launchId || a.launchId === Number(launchId))
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
    return ok({ alerts });
  }),

  route('post', '/sentinel/alerts/:id/ack', { perm: 'alertas.edit' }, ({ user, params }) => {
    const a = db.state.sentinel.alerts.find((x) => x.id === Number(params['id']));
    if (!a || !allowedSlugs(user).has(a.slug)) return fail(404, 'Alerta não encontrado.', 'NOT_FOUND');
    a.acknowledgedAt = new Date(now()).toISOString();
    a.acknowledgedBy = user.email;
    db.save();
    return ok({ alert: a });
  }),

  route('post', '/sentinel/alerts/:id/silence', { perm: 'alertas.edit' }, ({ user, params, body }) => {
    const hours = Number((body as { hours?: unknown } | null)?.hours);
    if (![1, 6, 24].includes(hours)) return failIssues('Silenciar por 1, 6 ou 24 horas.', ['hours']);
    const a = db.state.sentinel.alerts.find((x) => x.id === Number(params['id']));
    if (!a || !allowedSlugs(user).has(a.slug)) return fail(404, 'Alerta não encontrado.', 'NOT_FOUND');
    a.silencedUntil = new Date(now() + hours * 3_600_000).toISOString();
    db.save();
    return ok({ alert: a });
  }),

  route('get', '/sentinel/launches', { perm: 'alertas.view' }, ({ user, url }) => {
    const slug = url.searchParams.get('slug');
    const status = url.searchParams.get('status') ?? 'all';
    const allowed = allowedSlugs(user);
    if (slug && !allowed.has(slug)) return fail(404, 'Projeto não encontrado.', 'FUNNEL_NOT_FOUND');
    const launches = db.state.sentinel.launches
      .filter((l) => allowed.has(l.slug) && (!slug || l.slug === slug))
      .map(withLastCheck)
      .filter((l) => status === 'all' || l.status === status)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    db.save();
    return ok({ launches });
  }),

  route('get', '/sentinel/launches/:id', { perm: 'alertas.view' }, ({ user, params }) => {
    const l = db.state.sentinel.launches.find((x) => x.id === Number(params['id']));
    if (!l || !allowedSlugs(user).has(l.slug)) return fail(404, 'Lançamento não encontrado.', 'NOT_FOUND');
    const launch = withLastCheck(l);
    const alerts = db.state.sentinel.alerts.filter((a) => a.launchId === l.id);
    return ok({ launch, checks: mockChecks(l, now()), alerts });
  }),

  route('post', '/sentinel/launches', { perm: 'alertas.edit' }, ({ user, body }) => {
    const b = (body ?? {}) as { slug?: unknown; url?: unknown };
    const slug = String(b.slug ?? '');
    const funnel = db.state.funnels.find((f) => f.slug === slug && f.isActive);
    if (!funnel || !canSeeFunnel(user, funnel)) return fail(404, 'Projeto não encontrado ou inativo.', 'FUNNEL_NOT_FOUND');
    const page = normalize(String(b.url ?? ''));
    if (!page) return fail(400, 'Informe o endereço https da página (ex.: https://doe.site.org/campanha).', 'INVALID_URL');
    const known = (PROFILES[slug]?.pages ?? []).map((p) => p.domain);
    if (!known.includes(page.domain)) {
      return fail(400, `O domínio ${page.domain} não aparece nos checkouts deste projeto nos últimos 90 dias.`, 'UNKNOWN_DOMAIN');
    }
    const s = db.state.sentinel;
    const active = s.launches.find((l) => l.slug === slug && l.pageDomain === page.domain && l.pageSlug === page.slug && l.status === 'watching');
    if (active) return ok({ launch: withLastCheck(active) });
    const t = now();
    const launch: SentinelLaunch = {
      id: ++s.seq,
      slug,
      url: page.url,
      pageDomain: page.domain,
      pageSlug: page.slug,
      source: 'manual',
      status: 'watching',
      verdict: null,
      reference: { checkouts: 1200, paid: 300, source: 'irmas' },
      milestones: [],
      startedAt: new Date(t).toISOString(),
      endsAt: new Date(t + 24 * 3_600_000).toISOString(),
      closedAt: null,
      createdBy: user.email,
      lastCheck: null,
    };
    s.launches.push(launch);
    db.save();
    return ok({ launch: withLastCheck(launch) });
  }),

  route('post', '/sentinel/launches/:id/close', { perm: 'alertas.edit' }, ({ user, params }) => {
    const l = db.state.sentinel.launches.find((x) => x.id === Number(params['id']));
    if (!l || !allowedSlugs(user).has(l.slug)) return fail(404, 'Lançamento não encontrado.', 'NOT_FOUND');
    if (l.status === 'watching') {
      l.status = 'closed';
      l.closedAt = new Date(now()).toISOString();
      db.save();
    }
    return ok({ launch: withLastCheck(l) });
  }),
];
