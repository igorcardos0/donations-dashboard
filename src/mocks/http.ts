import { http, HttpResponse } from 'msw';
import type { Funnel } from '@core/models';
import { db } from './db/db';
import { LATENCY_RANGES } from './db/settings';
import { verifyToken } from './db/token';
import type { MockUser } from './seed/users';
import { intBetween, sleep } from './util';

/**
 * Infraestrutura dos handlers: envelope {ok:true,...}, erros no formato do
 * NestJS ({ok:false,statusCode,message,error}), autenticação Bearer, permissões,
 * escopo por projeto (funnelIds) e o "caos" da DevToolbar (latência e erros).
 */

let API = '/api';
export function setApiBase(base: string): void {
  API = base.replace(/\/$/, '');
}

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
};

export function ok(body: Record<string, unknown> = {}, status = 200): Response {
  return HttpResponse.json({ ok: true, ...body }, { status });
}

/** Erro no formato das exceções do backend: `{ok:false, error, message}` (sem statusCode). */
export function fail(status: number, message: string, error?: string): Response {
  return HttpResponse.json({ ok: false, error: error ?? (STATUS_TEXT[status] ?? 'Error').toUpperCase().replace(/ /g, '_'), message }, { status });
}

/** 422 do zod no backend: sem `message`, só `issues`. */
export function failIssues(message: string, path: (string | number)[] = []): Response {
  return HttpResponse.json({ ok: false, error: 'VALIDATION', issues: [{ path, message }] }, { status: 422 });
}

export function can(user: MockUser, keys: string | string[]): boolean {
  if (user.isAdmin) return true;
  const list = Array.isArray(keys) ? keys : [keys];
  return list.some((k) => user.permissions.includes(k));
}

export function canSeeFunnel(user: MockUser, funnel: Funnel): boolean {
  return user.isAdmin || user.funnelIds.includes(funnel.id);
}

export function visibleFunnels(user: MockUser): Funnel[] {
  return db.state.funnels.filter((f) => canSeeFunnel(user, f));
}

async function authenticate(request: Request): Promise<MockUser | null> {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = await verifyToken(token);
  if (!payload) return null;
  const revoked = db.state.revokedBeforeSec;
  if (revoked != null && payload.iat < revoked) return null;
  const user = db.state.users.find((u) => u.email.toLowerCase() === payload.email.toLowerCase());
  return user && user.isActive ? user : null;
}

export interface Ctx {
  request: Request;
  url: URL;
  params: Record<string, string>;
  user: MockUser;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  funnel: Funnel;
}

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';

interface RouteOptions {
  /** false = rota pública (login). */
  auth?: boolean;
  /** Qualquer uma das chaves (admin sempre passa). */
  perm?: string | string[];
  /** Resolve :slug ou :id para um projeto visível ao usuário. */
  scope?: 'slug' | 'id';
  /** false = imune a erros injetados. */
  chaos?: boolean;
}

export function route(method: Method, path: string, opts: RouteOptions, handler: (ctx: Ctx) => Response | Promise<Response>) {
  return http[method](`${API}${path}`, async ({ request, params }) => {
    const [min, max] = LATENCY_RANGES[db.settings.latency];
    if (max > 0) await sleep(intBetween(Math.random, min, max));

    const s = db.settings;
    const matchesPattern = !s.errorPattern || new RegExp(s.errorPattern, 'i').test(path);
    if (opts.chaos !== false && s.errorRate > 0 && matchesPattern && Math.random() < s.errorRate) {
      return fail(500, 'Erro interno simulado pela DevToolbar.');
    }

    let user = null as unknown as MockUser;
    if (opts.auth !== false) {
      const found = await authenticate(request);
      if (!found) return fail(401, 'Sessão inválida ou expirada.');
      user = found;
      if (opts.perm && !can(user, opts.perm)) return fail(403, 'Você não tem permissão para esta ação.');
    }

    const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]));
    let funnel = null as unknown as Funnel;
    if (opts.scope) {
      const found =
        opts.scope === 'slug'
          ? db.state.funnels.find((f) => f.slug === p['slug'])
          : db.state.funnels.find((f) => f.id === Number(p['id']));
      if (!found) return fail(404, 'Projeto não encontrado.');
      if (user && !canSeeFunnel(user, found)) return fail(403, 'Você não tem acesso a este projeto.');
      funnel = found;
    }

    let body: unknown = null;
    if (method !== 'get' && method !== 'delete') {
      try {
        body = await request.clone().json();
      } catch {
        body = null;
      }
    }
    return handler({ request, url: new URL(request.url), params: p, user, body, funnel });
  });
}

export function publicUser(u: MockUser) {
  const { password: _password, ...rest } = u;
  void _password;
  return rest;
}

export function currentUser(u: MockUser) {
  return { id: u.id, email: u.email, name: u.name, isAdmin: u.isAdmin, permissions: u.isAdmin ? [] : [...u.permissions] };
}
