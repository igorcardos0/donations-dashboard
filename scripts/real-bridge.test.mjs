// Teste da ponte com um backend FALSO (nada sai da máquina): node --test scripts/
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

const SECRET = 'segredo-de-teste';
const calls = [];

/** Backend falso: valida o token como o SessionGuard (HMAC do payload base64url). */
const fake = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks).toString('utf8');
  calls.push({ method: req.method, url: req.url, auth: req.headers.authorization ?? null, body });
  const json = (status, b) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(b));
  };
  if (req.url === '/api/auth/login') {
    const { email, password } = JSON.parse(body);
    return password === 'certa' ? json(200, { ok: true, user: { email } }) : json(401, { ok: false, error: 'INVALID_CREDENTIALS', message: 'E-mail ou senha inválidos.' });
  }
  const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  const [p, s] = token.split('.');
  const valid = p && s && createHmac('sha256', SECRET).update(p).digest('base64url') === s;
  if (!valid) return json(401, { ok: false, error: 'INVALID_SESSION', message: 'Sessão inválida ou expirada.' });
  const { email } = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
  if (req.url === '/api/users/me') return json(200, { ok: true, user: { id: 7, email, name: 'Teste', isAdmin: false, permissions: ['registros.view'] } });
  return json(200, { ok: true, echo: req.url });
});

let bridge;
let base;

before(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  process.env.AUTH_SECRET = SECRET;
  process.env.UPSTREAM = `http://127.0.0.1:${fake.address().port}/api`;
  process.env.REAL_ENV_FILE = '/dev/null';
  delete process.env.REAL_WRITES;
  const { createBridge } = await import('./real-bridge.mjs');
  bridge = createBridge();
  await new Promise((r) => bridge.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${bridge.address().port}/api`;
});

after(() => {
  bridge?.close();
  fake.close();
});

const post = (path, body, headers = {}) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('login: confere a senha no backend e devolve token + usuário completo', async () => {
  const r = await post('/auth/login', { email: 'ana@x.org', password: 'certa', remember: true });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.user.email, 'ana@x.org');
  assert.deepEqual(j.user.permissions, ['registros.view']);
  const payload = JSON.parse(Buffer.from(j.token.split('.')[0], 'base64url').toString('utf8'));
  assert.equal(payload.exp - payload.iat, 60 * 60 * 24 * 30);
  assert.ok(Date.parse(j.expiresAt) > Date.now());
});

test('login: senha errada devolve o erro do backend', async () => {
  const r = await post('/auth/login', { email: 'ana@x.org', password: 'errada' });
  assert.equal(r.status, 401);
  assert.equal((await r.json()).message, 'E-mail ou senha inválidos.');
});

test('repasse com o Bearer do navegador; leituras POST liberadas', async () => {
  const { token } = await (await post('/auth/login', { email: 'ana@x.org', password: 'certa' })).json();
  const auth = { authorization: `Bearer ${token}` };
  const g = await fetch(`${base}/funnels?x=1`, { headers: auth });
  assert.equal((await g.json()).echo, '/api/funnels?x=1');
  const q = await post('/funnels/patas/records/query', { page: 1 }, auth);
  assert.equal(q.status, 200);
});

test('somente leitura: escrita bloqueada antes de chegar ao backend', async () => {
  const before = calls.length;
  const r = await fetch(`${base}/funnels/1`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'READ_ONLY_BRIDGE');
  const d = await post('/funnels/patas/records/delete', { leadIds: ['x'] });
  assert.equal(d.status, 403);
  assert.equal(calls.length, before, 'nada foi repassado');
});

test('logout é local', async () => {
  const r = await post('/auth/logout', {});
  assert.deepEqual(await r.json(), { ok: true });
});
