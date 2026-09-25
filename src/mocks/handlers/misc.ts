import type { ManualField, PixelRoute, UtmifyToken } from '@core/models';
import { db } from '../db/db';
import { now } from '../db/clock';
import type { MockPixelRoute, MockUtmifyToken } from '../seed/integrations';
import { buildManualValues } from '@domain/manual-fields';
import { resolveModules } from '@domain/project-modules';
import { tokenUsage } from '@domain/pixel-routing';
import { fail, failIssues, ok, route, visibleFunnels } from '../http';

const stamp = () => new Date(now()).toISOString();
const nextId = (items: { id: number }[]) => Math.max(0, ...items.map((i) => i.id)) + 1;
/** Igual ao backend (maskToken): "••••" + 6 últimos. */
const preview = (token: string) => (token.length > 6 ? `••••${token.slice(-6)}` : '••••');
const normalizeFunnel = (v: string) => v.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const byCreation = (a: { createdAt: string; id: number }, b: { createdAt: string; id: number }) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id;

function pixelIssue(r: { pixelId?: unknown; token?: unknown }, requireToken: boolean): string | null {
  const pixelId = String(r.pixelId ?? '').trim();
  if (!pixelId) return 'Informe o ID do pixel.';
  if (!/^\d+$/.test(pixelId)) return 'O ID do pixel deve conter apenas dígitos.';
  const token = String(r.token ?? '').trim();
  if ((requireToken || token) && token.length < 20) return 'Token muito curto — verifique o access token do Facebook.';
  return null;
}

function publicToken(t: MockUtmifyToken): UtmifyToken {
  const { token: _t, ...rest } = t;
  void _t;
  return rest;
}

function publicRoute(r: MockPixelRoute): PixelRoute {
  const { token: _t, ...rest } = r;
  void _t;
  return rest;
}

function slugifyKey(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const manualOff = (f: Parameters<typeof resolveModules>[0]) =>
  resolveModules(f).manualRecords ? null : fail(404, 'Este projeto não tem registros manuais habilitados.');
const appOff = (f: Parameters<typeof resolveModules>[0]) =>
  resolveModules(f).appAttribution ? null : fail(404, 'Este projeto não tem a atribuição do app habilitada.');

export const miscHandlers = () => [
  // ----- Registros manuais -----
  route('get', '/funnels/:slug/manual-records', { perm: 'manual.view', scope: 'slug' }, ({ funnel }) =>
    manualOff(funnel) ??
    ok({
      fields: (db.state.manualFields[funnel.slug] ?? []).sort((a, b) => a.position - b.position),
      records: db.state.manualRecords[funnel.slug] ?? [],
    }),
  ),
  route('post', '/funnels/:slug/manual-records', { perm: 'manual.create', scope: 'slug' }, ({ funnel, body }) => {
    const off = manualOff(funnel);
    if (off) return off;
    const list = (db.state.manualRecords[funnel.slug] ??= []);
    const fields = [...(db.state.manualFields[funnel.slug] ?? [])].sort((a, b) => a.position - b.position);
    // Mesma conversão/validação do backend; o primeiro erro vira a mensagem.
    const { values, errors } = buildManualValues(fields, (body?.values ?? {}) as Record<string, unknown>);
    const firstError = fields.map((f) => errors[f.key]).find(Boolean);
    if (firstError) return fail(400, firstError);
    const record = { id: nextId(list), createdAt: stamp(), data: values };
    list.unshift(record);
    db.save();
    return ok({ record }, 201);
  }),
  route('post', '/funnels/:slug/manual-records/delete', { perm: 'manual.delete', scope: 'slug' }, ({ funnel, body }) => {
    const ids: number[] = Array.isArray(body?.ids) ? body.ids.map(Number) : [];
    db.state.manualRecords[funnel.slug] = (db.state.manualRecords[funnel.slug] ?? []).filter((r) => !ids.includes(r.id));
    db.save();
    return ok({ deleted: ids.length });
  }),
  route('post', '/funnels/:slug/manual-records/fields', { perm: 'manual.fields', scope: 'slug' }, ({ funnel, body }) => {
    const list = (db.state.manualFields[funnel.slug] ??= []);
    const label = String(body?.label ?? '').trim();
    if (!label) return fail(400, 'Informe o nome do campo.');
    const base = slugifyKey(label).replace(/^([^a-z])/, 'f_$1') || 'campo';
    const key = String(body?.key || base).toLowerCase();
    if (list.some((f) => f.key === key)) return fail(409, `Já existe um campo com a chave "${key}".`);
    const field: ManualField = {
      id: nextId(list),
      key,
      label,
      type: body?.type ?? 'text',
      required: !!body?.required,
      position: Math.max(0, ...list.map((f) => f.position)) + 1,
    };
    list.push(field);
    db.save();
    return ok({ field }, 201);
  }),
  route('patch', '/funnels/:slug/manual-records/fields/:fieldId', { perm: 'manual.fields', scope: 'slug' }, ({ funnel, params, body }) => {
    const field = (db.state.manualFields[funnel.slug] ?? []).find((f) => f.id === Number(params['fieldId']));
    if (!field) return fail(404, 'Campo não encontrado.');
    Object.assign(field, body ?? {});
    db.save();
    return ok({ field });
  }),
  route('delete', '/funnels/:slug/manual-records/fields/:fieldId', { perm: 'manual.fields', scope: 'slug' }, ({ funnel, params }) => {
    db.state.manualFields[funnel.slug] = (db.state.manualFields[funnel.slug] ?? []).filter((f) => f.id !== Number(params['fieldId']));
    db.save();
    return ok({ id: Number(params['fieldId']) });
  }),

  // ----- Atribuição do app -----
  route('get', '/funnels/:slug/app-redirects', { perm: 'app.view', scope: 'slug' }, ({ funnel }) => {
    const off = appOff(funnel);
    if (off) return off;
    const records = db.appRedirects(funnel.slug);
    return ok({ total: records.length, records });
  }),

  route('post', '/funnels/:slug/app-redirects/delete', { perm: 'app.delete', scope: 'slug' }, ({ funnel, body }) => {
    const off = appOff(funnel);
    if (off) return off;
    const cids: string[] = Array.isArray(body?.cids) ? body.cids.map(String).filter(Boolean) : [];
    if (!cids.length) return failIssues('Informe os registros a excluir.', ['cids']);
    const existing = new Set(db.appRedirects(funnel.slug).map((r) => r.cid));
    const del = cids.filter((c) => existing.has(c));
    db.state.appDeleted[funnel.slug] = [...new Set([...(db.state.appDeleted[funnel.slug] ?? []), ...del])];
    db.save();
    return ok({ deleted: del.length });
  }),

  // ----- Tokens Utmify -----
  route('get', '/utmify-tokens', { perm: 'tokens.view' }, () =>
    ok({
      tokens: [...db.state.utmifyTokens]
        .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.label.localeCompare(b.label, 'pt-BR'))
        .map(publicToken),
    }),
  ),
  route('post', '/utmify-tokens', { perm: 'tokens.create' }, ({ body }) => {
    const token = String(body?.token ?? '').trim();
    const label = String(body?.label ?? '').trim();
    if (label.length < 2) return fail(400, 'Informe um apelido para o token.');
    if (token.length < 10) return fail(400, 'Token muito curto — verifique o token da Utmify.');
    if (db.state.utmifyTokens.some((t) => t.label.toLowerCase() === label.toLowerCase())) return fail(409, 'Já existe um token com esse apelido.');
    const created: MockUtmifyToken = {
      id: nextId(db.state.utmifyTokens),
      label,
      token,
      tokenPreview: preview(token),
      isActive: body?.isActive !== false,
      createdAt: stamp(),
      updatedAt: stamp(),
    };
    db.state.utmifyTokens.push(created);
    db.save();
    return ok({ token: publicToken(created) }, 201);
  }),
  route('patch', '/utmify-tokens/:id', { perm: 'tokens.edit' }, ({ params, body }) => {
    const t = db.state.utmifyTokens.find((x) => x.id === Number(params['id']));
    if (!t) return fail(404, 'Token da Utmify não encontrado.');
    if (body?.label != null) {
      const label = String(body.label).trim();
      if (label.length < 2) return fail(400, 'Informe um apelido para o token.');
      if (db.state.utmifyTokens.some((x) => x.id !== t.id && x.label.toLowerCase() === label.toLowerCase())) return fail(409, 'Já existe um token com esse apelido.');
      t.label = label;
    }
    if (body?.token && String(body.token).trim().length < 10) return fail(400, 'Token muito curto — verifique o token da Utmify.');
    if (body?.isActive != null) t.isActive = !!body.isActive;
    if (body?.token) {
      t.token = String(body.token);
      t.tokenPreview = preview(t.token);
    }
    t.updatedAt = stamp();
    db.save();
    return ok({ token: publicToken(t) });
  }),
  // "Usado por" (igual ao backend: colunas do projeto + domínio + página, no escopo do usuário).
  route('get', '/utmify-tokens/:id/usage', { perm: 'tokens.view' }, ({ params, user }) => {
    const id = Number(params['id']);
    const funnels = visibleFunnels(user);
    const usage = new Map(tokenUsage(funnels, id).map((u) => [u.slug, u]));
    const entry = (slug: string) => {
      const f = funnels.find((x) => x.slug === slug);
      if (!f) return null;
      if (!usage.has(slug)) usage.set(slug, { slug, name: f.name, places: [] });
      return usage.get(slug)!;
    };
    for (const [slug, list] of Object.entries(db.state.domainConfigs)) {
      for (const c of list) if (c.utmifyTokenId === id) entry(slug)?.places.push(`Domínio ${c.domain}`);
    }
    for (const [slug, byDomain] of Object.entries(db.state.slugConfigs)) {
      for (const c of Object.values(byDomain).flat()) {
        if (c.utmifyTokenId === id) entry(slug)?.places.push(`Página ${c.pageDomain ? `${c.pageDomain}.… ` : ''}${c.pageSlug ? `/${c.pageSlug}` : '(sem página)'}`);
      }
    }
    return ok({ usage: [...usage.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) });
  }),
  route('delete', '/utmify-tokens/:id', { perm: 'tokens.delete' }, ({ params }) => {
    const id = Number(params['id']);
    if (!db.state.utmifyTokens.some((x) => x.id === id)) return fail(404, 'Token da Utmify não encontrado.');
    db.state.utmifyTokens = db.state.utmifyTokens.filter((x) => x.id !== id);
    // Mesmo efeito do backend: os projetos perdem o vínculo (colunas de id viram null).
    for (const f of db.state.funnels) {
      for (const k of ['utmifyTokenId', 'firstNameFallbackUtmifyTokenId', 'directDonationUtmifyTokenId'] as const) {
        if (f[k] === id) f[k] = null;
      }
    }
    db.save();
    return ok({ id: Number(params['id']) });
  }),

  // ----- Pixels Meta (CAPI) -----
  route('get', '/fb-pixel-routes', { perm: 'pixels.view' }, () =>
    ok({ routes: [...db.state.pixelRoutes].sort((a, b) => a.funnel.localeCompare(b.funnel) || byCreation(a, b)).map(publicRoute) }),
  ),
  route('get', '/fb-pixel-routes/:id/token', { perm: 'pixels.edit' }, ({ params }) => {
    const r = db.state.pixelRoutes.find((x) => x.id === Number(params['id']));
    return r ? ok({ token: r.token }) : fail(404, 'Rota de pixel não encontrada.');
  }),
  route('post', '/fb-pixel-routes', { perm: 'pixels.create' }, ({ body }) => {
    const created: MockPixelRoute = {
      id: nextId(db.state.pixelRoutes),
      funnel: String(body?.funnel ?? ''),
      matchValue: body?.matchValue || null,
      pixelId: String(body?.pixelId ?? ''),
      token: String(body?.token ?? ''),
      tokenPreview: preview(String(body?.token ?? '')),
      isActive: body?.isActive !== false,
      createdAt: stamp(),
      updatedAt: stamp(),
    };
    db.state.pixelRoutes.push(created);
    db.save();
    return ok({ route: publicRoute(created) }, 201);
  }),
  route('post', '/fb-pixel-routes/batch', { perm: 'pixels.create' }, ({ body }) => {
    const funnel = normalizeFunnel(String(body?.funnel ?? ''));
    if (!funnel) return fail(400, 'Informe o funil.');
    const routes = Array.isArray(body?.routes) ? body.routes : [];
    if (!routes.length) return fail(400, 'Adicione pelo menos um pixel.');
    if (routes.length > 50) return fail(400, 'Máximo de 50 pixels por vez.');
    for (const r of routes) {
      const issue = pixelIssue(r, true);
      if (issue) return fail(400, issue);
    }
    const created = routes.map((r: Record<string, unknown>) => {
      const token = String(r['token'] ?? '');
      const item: MockPixelRoute = {
        id: nextId(db.state.pixelRoutes),
        funnel,
        matchValue: String(r['matchValue'] ?? '').trim() || null,
        pixelId: String(r['pixelId'] ?? '').trim(),
        token,
        tokenPreview: preview(token),
        isActive: r['isActive'] !== false,
        createdAt: stamp(),
        updatedAt: stamp(),
      };
      db.state.pixelRoutes.push(item);
      return publicRoute(item);
    });
    db.save();
    return ok({ routes: created }, 201);
  }),
  route('post', '/fb-pixel-routes/:id/conditions', { perm: 'pixels.create' }, ({ params, body }) => {
    const base = db.state.pixelRoutes.find((x) => x.id === Number(params['id']));
    if (!base) return fail(404, 'Rota não encontrada.');
    const values: string[] = Array.isArray(body?.matchValues) ? body.matchValues.map((v: unknown) => String(v).trim()) : [];
    if (!values.length) return fail(400, 'Informe ao menos uma condição.');
    // Sem repetir palavra-chave no mesmo pixel (compara sem maiúsculas).
    const taken = new Set(
      db.state.pixelRoutes.filter((r) => r.funnel === base.funnel && r.pixelId === base.pixelId).map((r) => (r.matchValue ?? '').trim().toLowerCase()),
    );
    const fresh = values.filter((v) => {
      const k = v.toLowerCase();
      if (!v || taken.has(k)) return false;
      taken.add(k);
      return true;
    });
    const created = fresh.map((v) => {
      const item: MockPixelRoute = { ...base, id: nextId(db.state.pixelRoutes), matchValue: v, createdAt: stamp(), updatedAt: stamp() };
      db.state.pixelRoutes.push(item);
      return publicRoute(item);
    });
    db.save();
    return ok({ routes: created }, 201);
  }),
  route('patch', '/fb-pixel-routes/:id', { perm: 'pixels.edit' }, ({ params, body }) => {
    const r = db.state.pixelRoutes.find((x) => x.id === Number(params['id']));
    if (!r) return fail(404, 'Rota de pixel não encontrada.');
    if (body?.pixelId != null || body?.token) {
      const issue = pixelIssue({ pixelId: body?.pixelId ?? r.pixelId, token: body?.token }, false);
      if (issue) return fail(400, issue);
    }
    if (body?.funnel != null) r.funnel = normalizeFunnel(String(body.funnel));
    if (body?.matchValue !== undefined) r.matchValue = String(body.matchValue ?? '').trim() || null;
    if (body?.pixelId != null) r.pixelId = String(body.pixelId).trim();
    if (body?.isActive != null) r.isActive = !!body.isActive;
    if (body?.token) {
      r.token = String(body.token);
      r.tokenPreview = preview(r.token);
    }
    r.updatedAt = stamp();
    db.save();
    return ok({ route: publicRoute(r) });
  }),
  route('delete', '/fb-pixel-routes/:id', { perm: 'pixels.delete' }, ({ params }) => {
    if (!db.state.pixelRoutes.some((x) => x.id === Number(params['id']))) return fail(404, 'Rota de pixel não encontrada.');
    db.state.pixelRoutes = db.state.pixelRoutes.filter((x) => x.id !== Number(params['id']));
    db.save();
    return ok({ id: Number(params['id']) });
  }),

  // ----- Notas (permissão notas.* — substitui o e-mail fixo) -----
  route('get', '/panel-notes', { perm: 'notas.view' }, () => ok({ notes: [...db.state.notes].sort((a, b) => a.id - b.id) })),
  route('post', '/panel-notes', { perm: 'notas.edit' }, ({ body }) => {
    if (typeof body?.title !== 'string' || !body.title.trim()) return fail(422, 'title precisa ser texto não vazio.');
    if (body?.content != null && typeof body.content !== 'string') return fail(422, 'content precisa ser texto.');
    const title = body.title.trim().slice(0, 160);
    // Chave derivada do título na criação e nunca mais muda (panel-notes.service).
    const base = (slugifyKey(title).replace(/_/g, '-').slice(0, 70) || 'lembrete').replace(/-+$/, '');
    let key = base;
    for (let n = 2; db.state.notes.some((x) => x.key === key); n++) key = `${base}-${n}`;
    const note = { id: nextId(db.state.notes), key, title, content: body.content ?? '', createdAt: stamp(), updatedAt: stamp() };
    db.state.notes.push(note);
    db.save();
    return ok({ note }, 201);
  }),
  route('patch', '/panel-notes/:key', { perm: 'notas.edit' }, ({ params, body }) => {
    const note = db.state.notes.find((n) => n.key === params['key']);
    if (!note) return fail(404, `Nota "${params['key']}" não encontrada.`);
    if (body?.title === undefined && body?.content === undefined) return fail(422, 'Envie title e/ou content para atualizar.');
    if (body?.title !== undefined && (typeof body.title !== 'string' || !body.title.trim())) return fail(422, 'title precisa ser texto não vazio.');
    if (body?.content !== undefined && typeof body.content !== 'string') return fail(422, 'content precisa ser texto.');
    if (body?.title !== undefined) note.title = body.title.trim().slice(0, 160);
    if (body?.content !== undefined) note.content = body.content;
    note.updatedAt = stamp();
    db.save();
    return ok({ note });
  }),
  route('delete', '/panel-notes/:key', { perm: 'notas.edit' }, ({ params }) => {
    if (!db.state.notes.some((n) => n.key === params['key'])) return fail(404, `Nota "${params['key']}" não encontrada.`);
    db.state.notes = db.state.notes.filter((n) => n.key !== params['key']);
    db.save();
    return ok({ key: params['key'] });
  }),
];

