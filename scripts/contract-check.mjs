#!/usr/bin/env node
// Confere o contrato do backend real com o que o painel espera — SÓ LEITURA
// (GET e as consultas POST de registros/métricas; nada é criado, alterado ou apagado).
//
// Uso:
//   API_URL=http://localhost:3000/api TOKEN=... SLUG=patas-do-sol node scripts/contract-check.mjs
//   (npm run contract -- --metrics   inclui a Análise, que varre a tabela inteira)
//
// TOKEN: o mesmo Bearer do painel (docs/backend/01-mudancas-auth.md).
// Saída: ✓ ok · ✗ quebra o painel · ! campo que o painel lê e não veio · - pulado (sem permissão/recurso pendente)

const API = (process.env.API_URL ?? 'http://localhost:3000/api').replace(/\/$/, '');
const TOKEN = process.env.TOKEN;
const SLUG_ENV = process.env.SLUG;
const WITH_METRICS = process.argv.includes('--metrics');

if (!TOKEN) {
  console.error('Defina TOKEN (Bearer da sessão). Ver docs/backend/01-mudancas-auth.md.');
  process.exit(2);
}

let failures = 0;
let warnings = 0;

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${TOKEN}`, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* corpo vazio */
  }
  return { status: res.status, json };
}

/** Confere chaves (com tipo) de um objeto. `?` no fim = pode ser null. */
function checkShape(label, obj, shape) {
  const missing = [];
  for (const [key, type] of Object.entries(shape)) {
    const nullable = type.endsWith('?');
    const t = nullable ? type.slice(0, -1) : type;
    const v = obj?.[key];
    if (v === undefined) missing.push(`${key} (ausente)`);
    else if (v === null && !nullable) missing.push(`${key} (null)`);
    else if (v !== null && t !== 'any' && (t === 'array' ? !Array.isArray(v) : typeof v !== t)) missing.push(`${key} (${typeof v}, esperado ${t})`);
  }
  if (missing.length) {
    warnings++;
    console.log(`  ! ${label}: ${missing.join(', ')}`);
  }
}

async function step(label, fn) {
  try {
    const r = await fn();
    if (r === 'skip') console.log(`- ${label}`);
    else console.log(`✓ ${label}`);
  } catch (err) {
    failures++;
    console.log(`✗ ${label}: ${err.message}`);
  }
}

function expectOk(r, key) {
  if (r.status === 403) return 'skip';
  if (r.status >= 400 || r.json?.ok !== true) throw new Error(`HTTP ${r.status} ${JSON.stringify(r.json)?.slice(0, 200)}`);
  if (key && r.json[key] === undefined) throw new Error(`envelope sem "${key}"`);
  return r.json;
}

const FUNNEL = {
  id: 'number', name: 'string', slug: 'string', funnelKey: 'string', isActive: 'boolean', kind: 'string',
  webhookProvider: 'string', donationRegionUs: 'boolean', utmifyDashboardTimezone: 'number', utmifyEnabled: 'boolean',
  capiEnabled: 'boolean', icTableName: 'string', webhookTableName: 'string', webhookInfopagoDirectApiPath: 'string',
  utmifyTokenId: 'number?', leadMatchPixelKey: 'string?', transfeeraPixKeys: 'string?', showcaseGoal: 'number?',
  createdAt: 'string', updatedAt: 'string',
};
const RECORD = {
  leadId: 'string', event: 'string', data: 'string', paidAt: 'string?', amount: 'any', amountCents: 'number?',
  gateway: 'string?', utmCampaign: 'string?', pageUrl: 'string?', matchSource: 'string?', utmifySentAt: 'string?',
  capiSentAt: 'string?', funnelEvents: 'any', feeCovered: 'boolean?',
};

console.log(`Contrato do painel contra ${API}\n`);

let me = null;
let slug = SLUG_ENV;

await step('GET /users/me', async () => {
  const j = expectOk(await call('GET', '/users/me'), 'user');
  if (j === 'skip') throw new Error('403 em /users/me');
  me = j.user;
  checkShape('user', me, { id: 'number', email: 'string', isAdmin: 'boolean', permissions: 'array' });
});

await step('GET /funnels (lista de projetos)', async () => {
  const j = expectOk(await call('GET', '/funnels'), 'funnels');
  if (j === 'skip') return 'skip';
  if (!j.funnels.length) throw new Error('lista vazia (escopo funnelIds?)');
  checkShape('funnel', j.funnels[0], FUNNEL);
  if (!('modules' in j.funnels[0])) console.log('  - modules ausente: pendente (doc 03), o painel usa o fallback');
  slug ??= j.funnels[0].slug;
});

if (!slug) {
  console.log('\nSem SLUG e sem lista de projetos: pulando os endpoints por projeto.');
} else {
  console.log(`\nProjeto: ${slug}`);
  await step(`GET /funnels/${slug}`, async () => {
    const j = expectOk(await call('GET', `/funnels/${slug}`), 'funnel');
    if (j !== 'skip') checkShape('funnel', j.funnel, FUNNEL);
    return j === 'skip' ? 'skip' : undefined;
  });

  const today = new Date().toISOString().slice(0, 10);
  await step('POST records/query', async () => {
    const j = expectOk(
      await call('POST', `/funnels/${slug}/records/query`, { page: 1, pageSize: 2, includeFunnel: true, includeFacets: false, dataFrom: today, dataTo: today }),
      'records',
    );
    if (j === 'skip') return 'skip';
    checkShape('resultado', j, { total: 'number', summary: 'object', records: 'array', paidBreakdown: 'object', funnelDropoff: 'object' });
    checkShape('summary', j.summary, { icCount: 'number', paidCount: 'number', paidValue: 'number', paidFunnelCount: 'number', currency: 'string', brlRate: 'number?' });
    if (j.records[0]) checkShape('registro', j.records[0], RECORD);
  });

  await step('POST records/facets', async () => {
    const j = expectOk(await call('POST', `/funnels/${slug}/records/facets`, { page: 1, pageSize: 1 }));
    if (j === 'skip') return 'skip';
    checkShape('facetas', j, { campaigns: 'array', gateways: 'array', domains: 'array', slugs: 'array' });
  });

  await step('POST records/stats (doc 04)', async () => {
    const r = await call('POST', `/funnels/${slug}/records/stats`, { bucket: 'day', dataFrom: today, dataTo: today });
    if (r.status === 404) {
      console.log('  - ainda não existe: manter features.stats=false no config.json');
      return 'skip';
    }
    const j = expectOk(r, 'series');
    if (j !== 'skip') checkShape('stats', j, { bucket: 'string', currency: 'string', series: 'array', groups: 'array' });
  });

  for (const [path, key] of [
    ['domain-configs', 'configs'],
    ['slug-configs?domain=', 'configs'],
    ['page-domains', 'domains'],
    ['campaign-domains', 'domains'],
  ]) {
    await step(`GET /funnels/${slug}/${path}`, async () => expectOk(await call('GET', `/funnels/${slug}/${path}`), key) === 'skip' ? 'skip' : undefined);
  }

  // Clarity: só leituras do banco (não chamam a API do Clarity nem gastam cota). CLARITY_SLUG troca o projeto.
  const claritySlug = process.env.CLARITY_SLUG ?? slug;
  await step(`GET /clarity/${claritySlug}/config|summary|pages (Comportamento)`, async () => {
    const c = expectOk(await call('GET', `/clarity/${claritySlug}/config`), 'config');
    if (c === 'skip') return 'skip';
    if (!c.config.configured) {
      console.log(`  - Clarity não configurado em ${claritySlug} (use CLARITY_SLUG=...)`);
      return;
    }
    if ('token' in c.config || 'tokenEnc' in c.config) throw new Error('a config expõe o token!');
    checkShape('clarity config', c.config, { projectId: 'string', tokenHint: 'string', isActive: 'boolean', dailyCallBudget: 'number', callsToday: 'number', lastSnapshotDate: 'string?' });
    const s = expectOk(await call('GET', `/clarity/${claritySlug}/summary?days=1`));
    checkShape('clarity summary', s, { configured: 'boolean', windowDays: 'number', snapshotDate: 'string?', availableDates: 'array', hasData: 'boolean', truncated: 'array', kpis: 'object?', devices: 'array', sources: 'array' });
    if (s.kpis) checkShape('clarity kpis', s.kpis, { sessions: 'number?', scrollDepth: 'number?', engagementTime: 'number?', rage: 'object', dead: 'object', quickback: 'object', scriptError: 'object', errorClick: 'object', excessiveScroll: 'object' });
    const p = expectOk(await call('GET', `/clarity/${claritySlug}/pages?days=1&sort=rage&minSessions=20&limit=5`), 'pages');
    checkShape('clarity pages', p, { snapshotDate: 'string?', minSessions: 'number', totalUrls: 'number', truncated: 'boolean', pages: 'array' });
    if (p.pages[0]) checkShape('clarity página', p.pages[0], { key: 'string', labels: 'object', sessions: 'number?', rage: 'object', dead: 'object', scrollDepth: 'number?', engagementTime: 'number?' });
  });

  if (WITH_METRICS) {
    await step('POST metrics/user-agent (Análise)', async () => {
      const j = expectOk(await call('POST', `/funnels/${slug}/metrics/user-agent`, {}), 'metrics');
      if (j === 'skip') return 'skip';
      checkShape('metrics', j.metrics, { overall: 'object', dimensions: 'array', segments: 'array', segmentCoverage: 'number', cached: 'boolean', elapsedMs: 'number' });
    });
  }
}

console.log('\nOrganização');
await step('GET /utmify-tokens', async () => {
  const j = expectOk(await call('GET', '/utmify-tokens'), 'tokens');
  if (j === 'skip') return 'skip';
  if (j.tokens[0]) checkShape('token', j.tokens[0], { id: 'number', label: 'string', tokenPreview: 'string', isActive: 'boolean' });
  if (j.tokens[0] && 'token' in j.tokens[0]) throw new Error('a listagem expõe o token completo!');
});
await step('GET /fb-pixel-routes', async () => {
  const j = expectOk(await call('GET', '/fb-pixel-routes'), 'routes');
  if (j === 'skip') return 'skip';
  if (j.routes[0]) checkShape('rota', j.routes[0], { id: 'number', funnel: 'string', matchValue: 'string?', pixelId: 'string', tokenPreview: 'string', isActive: 'boolean', createdAt: 'string' });
});
await step('GET /users', async () => {
  const j = expectOk(await call('GET', '/users'), 'users');
  if (j === 'skip') return 'skip';
  if (j.users[0]) checkShape('usuário', j.users[0], { id: 'number', email: 'string', isAdmin: 'boolean', isActive: 'boolean', lastLoginAt: 'string?', permissions: 'array', funnelIds: 'array' });
  if (j.users[0] && ('password' in j.users[0] || 'passwordHash' in j.users[0])) throw new Error('a listagem expõe a senha!');
});
await step('GET /clarity/projects', async () => {
  const r = await call('GET', '/clarity/projects');
  if (r.status === 404) {
    console.log('  - ainda não existe no servidor');
    return 'skip';
  }
  const j = expectOk(r, 'projects');
  if (j !== 'skip' && j.projects[0]) checkShape('projeto clarity', j.projects[0], { slug: 'string', name: 'string' });
  return j === 'skip' ? 'skip' : undefined;
});
await step('GET /users/permissions-catalog', async () => expectOk(await call('GET', '/users/permissions-catalog'), 'groups') === 'skip' ? 'skip' : undefined);
await step('GET /panel-notes (doc 05: notas.view)', async () => {
  const r = await call('GET', '/panel-notes');
  if (r.status === 403) {
    console.log('  - 403: ainda liberado por e-mail fixo (doc 05)');
    return 'skip';
  }
  expectOk(r, 'notes');
});
await step('Erro: formato de 404', async () => {
  const r = await call('GET', '/funnels/__slug-que-nao-existe__');
  if (r.status !== 404 && r.status !== 403) throw new Error(`esperado 404, veio ${r.status}`);
  if (r.json?.ok !== false || typeof (r.json?.message ?? r.json?.issues) === 'undefined') throw new Error(`corpo inesperado: ${JSON.stringify(r.json)}`);
});

console.log(`\n${failures ? `✗ ${failures} falha(s)` : '✓ sem falhas'}${warnings ? ` · ! ${warnings} aviso(s) de campo` : ''}`);
process.exit(failures ? 1 : 0);
