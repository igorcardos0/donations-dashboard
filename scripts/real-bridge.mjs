#!/usr/bin/env node
// Ponte local: o painel Angular (ng serve --configuration real) consumindo a API
// REAL sem nenhuma mudança no servidor.
//
// O backend de produção ainda não emite o token do login (docs/backend/01): hoje
// quem assina a sessão é o painel Next, com o mesmo AUTH_SECRET do backend. Esta
// ponte faz localmente exatamente o que o Next faz no servidor dele:
//   POST /api/auth/login  → confere e-mail/senha no /auth/login real → assina o token
//   POST /api/auth/logout → só responde ok (a sessão é o token no navegador)
//   /api/*                → repassa para a API real com o Bearer do navegador
//
// Segurança (produção compartilhada):
//   - Somente leitura por padrão: só GET e as consultas POST de leitura passam.
//     Ações que alteram dados voltam 403 READ_ONLY_BRIDGE. REAL_WRITES=1 libera.
//   - Escuta só em 127.0.0.1. Nada é gravado em disco; o segredo nunca é logado.
//
// Configuração (variáveis de ambiente ou arquivo .env.real.local, fora do git):
//   AUTH_SECRET  obrigatório — o MESMO do backend
//   UPSTREAM     padrão https://api.example.com/api
//   BRIDGE_PORT  padrão 4310
//   REAL_WRITES  1 = permite escrita (cuidado: é produção)

import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Lê KEY=VALUE de .env.real.local sem sobrescrever o que já veio do ambiente. */
function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
loadEnvFile(process.env.REAL_ENV_FILE ?? resolve(ROOT, '.env.real.local'));

const SECRET = process.env.AUTH_SECRET?.trim();
const UPSTREAM = (process.env.UPSTREAM ?? 'https://api.example.com/api').replace(/\/$/, '');
const PORT = Number(process.env.BRIDGE_PORT ?? 4310);
const WRITES = process.env.REAL_WRITES === '1';
const REMEMBER_TTL = 60 * 60 * 24 * 30; // "Permanecer conectado" (igual ao Next)
const SESSION_TTL = 60 * 60 * 12;

if (!SECRET) {
  console.error('[ponte] Falta AUTH_SECRET (o mesmo do backend). Ver docs/backend/08-ponte-api-real.md.');
  process.exit(2);
}

/** Consultas que são POST mas só leem (liberadas no modo somente leitura). */
const READ_POSTS = [
  /^\/auth\/login$/,
  /^\/funnels\/[^/]+\/records\/(query|facets|stats)$/,
  /^\/funnels\/[^/]+\/metrics\/user-agent$/,
  /^\/metrics\/campaign-revenue$/,
];

export function isReadOnlyAllowed(method, path) {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  return method === 'POST' && READ_POSTS.some((re) => re.test(path));
}

/** Mesmo formato de lib/session.ts do Next e de common/session-token.ts do backend. */
export function signSession(email, ttlSeconds, secret, nowMs = Date.now()) {
  const iat = Math.floor(nowMs / 1000);
  const payloadB64 = Buffer.from(JSON.stringify({ email, iat, exp: iat + ttlSeconds }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payloadB64).digest().toString('base64url');
  return { token: `${payloadB64}.${sig}`, expiresAt: new Date((iat + ttlSeconds) * 1000).toISOString() };
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

async function upstream(method, path, { headers = {}, body } = {}) {
  return fetch(UPSTREAM + path, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(125_000) });
}

async function login(req, res) {
  let input;
  try {
    input = JSON.parse((await readBody(req)).toString('utf8') || '{}');
  } catch {
    return send(res, 400, { ok: false, error: 'VALIDATION', message: 'Corpo inválido.' });
  }
  // 1) A senha é conferida pelo backend real (atualiza lastLoginAt, como no Next).
  const check = await upstream('POST', '/auth/login', {
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ email: input.email, password: input.password }),
  });
  const checked = await check.json().catch(() => null);
  if (!check.ok || checked?.ok !== true) return send(res, check.status || 502, checked ?? { ok: false, message: 'Falha no login.' });

  // 2) Sessão assinada aqui, no formato que o SessionGuard aceita.
  const session = signSession(checked.user.email, input.remember ? REMEMBER_TTL : SESSION_TTL, SECRET);

  // 3) O painel espera o usuário completo (doc 01): busca em /users/me com o token novo.
  const me = await upstream('GET', '/users/me', { headers: { authorization: `Bearer ${session.token}`, accept: 'application/json' } });
  const meBody = await me.json().catch(() => null);
  if (!me.ok || meBody?.ok !== true) {
    return send(res, 502, { ok: false, error: 'BRIDGE_SESSION', message: 'O backend recusou o token assinado pela ponte (AUTH_SECRET diferente?).' });
  }
  return send(res, 200, { ok: true, token: session.token, expiresAt: session.expiresAt, user: meBody.user });
}

async function forward(req, res, path) {
  const headers = {};
  for (const h of ['authorization', 'content-type', 'accept']) if (req.headers[h]) headers[h] = req.headers[h];
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req);
  const r = await upstream(req.method, path, { headers, body });
  const out = Buffer.from(await r.arrayBuffer());
  res.writeHead(r.status, {
    'content-type': r.headers.get('content-type') ?? 'application/json',
    'cache-control': 'no-store',
  });
  res.end(out);
  return r.status;
}

export function createBridge() {
  return createServer(async (req, res) => {
    const started = Date.now();
    const url = new URL(req.url ?? '/', 'http://bridge');
    const path = url.pathname.replace(/^\/api/, '') + url.search;
    const bare = url.pathname.replace(/^\/api/, '');
    let status = 0;
    try {
      if (!url.pathname.startsWith('/api/')) {
        status = 404;
        send(res, 404, { ok: false, message: 'A ponte só atende /api/*.' });
      } else if (req.method === 'POST' && bare === '/auth/login') {
        await login(req, res);
        status = res.statusCode;
      } else if (req.method === 'POST' && bare === '/auth/logout') {
        status = 200;
        send(res, 200, { ok: true });
      } else if (!WRITES && !isReadOnlyAllowed(req.method ?? 'GET', bare)) {
        status = 403;
        send(res, 403, {
          ok: false,
          error: 'READ_ONLY_BRIDGE',
          message: 'Ponte local em modo somente leitura: esta ação alteraria dados de produção. Rode com REAL_WRITES=1 para permitir.',
        });
      } else {
        status = await forward(req, res, path);
      }
    } catch (err) {
      status = 502;
      if (!res.headersSent) send(res, 502, { ok: false, error: 'BRIDGE_UPSTREAM', message: `API real indisponível: ${err.message}` });
    }
    console.log(`[ponte] ${req.method} ${bare} → ${status} ${Date.now() - started}ms`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createBridge().listen(PORT, '127.0.0.1', () => {
    console.log(`[ponte] http://127.0.0.1:${PORT}/api → ${UPSTREAM} · ${WRITES ? 'ESCRITA LIBERADA (produção!)' : 'somente leitura'}`);
  });
}
