import type { ManualField, PixelRoute, UtmifyToken } from '@core/models';
import { db } from '../db/db';
import { now } from '../db/clock';
import type { MockPixelRoute, MockUtmifyToken } from '../seed/integrations';
import { fail, ok, route } from '../http';

const stamp = () => new Date(now()).toISOString();
const nextId = (items: { id: number }[]) => Math.max(0, ...items.map((i) => i.id)) + 1;
const preview = (token: string) => `…${token.slice(-4)}`;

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

export const miscHandlers = () => [
  // ----- Registros manuais -----
  route('get', '/funnels/:slug/manual-records', { perm: 'manual.view', scope: 'slug' }, ({ funnel }) =>
    ok({
      fields: (db.state.manualFields[funnel.slug] ?? []).sort((a, b) => a.position - b.position),
      records: db.state.manualRecords[funnel.slug] ?? [],
    }),
  ),
  route('post', '/funnels/:slug/manual-records', { perm: 'manual.create', scope: 'slug' }, ({ funnel, body }) => {
    const list = (db.state.manualRecords[funnel.slug] ??= []);
    const fields = db.state.manualFields[funnel.slug] ?? [];
    const values = (body?.values ?? {}) as Record<string, unknown>;
    const missing = fields.filter((f) => f.required && (values[f.key] == null || values[f.key] === ''));
    if (missing.length) return fail(400, `Preencha: ${missing.map((f) => f.label).join(', ')}.`);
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
    const field: ManualField = {
      id: nextId(list),
      key: body?.key || slugifyKey(label),
      label,
      type: body?.type ?? 'text',
      required: !!body?.required,
      position: list.length + 1,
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
    const records = db.appRedirects(funnel.slug);
    return ok({ total: records.length, records });
  }),

  // ----- Tokens Utmify -----
  route('get', '/utmify-tokens', { perm: ['tokens.view', 'abrigos.view'] }, () => ok({ tokens: db.state.utmifyTokens.map(publicToken) })),
  route('post', '/utmify-tokens', { perm: 'tokens.create' }, ({ body }) => {
    const token = String(body?.token ?? '').trim();
    if (!body?.label || !token) return fail(400, 'Informe apelido e token.');
    const created: MockUtmifyToken = {
      id: nextId(db.state.utmifyTokens),
      label: String(body.label),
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
    if (!t) return fail(404, 'Token não encontrado.');
    if (body?.label != null) t.label = String(body.label);
    if (body?.isActive != null) t.isActive = !!body.isActive;
    if (body?.token) {
      t.token = String(body.token);
      t.tokenPreview = preview(t.token);
    }
    t.updatedAt = stamp();
    db.save();
    return ok({ token: publicToken(t) });
  }),
  route('delete', '/utmify-tokens/:id', { perm: 'tokens.delete' }, ({ params }) => {
    db.state.utmifyTokens = db.state.utmifyTokens.filter((x) => x.id !== Number(params['id']));
    db.save();
    return ok({ id: Number(params['id']) });
  }),

  // ----- Pixels Meta (CAPI) -----
  route('get', '/fb-pixel-routes', { perm: ['pixels.view', 'abrigos.view'] }, () => ok({ routes: db.state.pixelRoutes.map(publicRoute) })),
  route('get', '/fb-pixel-routes/:id/token', { perm: 'pixels.edit' }, ({ params }) => {
    const r = db.state.pixelRoutes.find((x) => x.id === Number(params['id']));
    return r ? ok({ token: r.token }) : fail(404, 'Rota não encontrada.');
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
    const funnel = String(body?.funnel ?? '');
    const routes = Array.isArray(body?.routes) ? body.routes : [];
    const created = routes.map((r: Record<string, unknown>) => {
      const token = String(r['token'] ?? '');
      const item: MockPixelRoute = {
        id: nextId(db.state.pixelRoutes),
        funnel,
        matchValue: (r['matchValue'] as string) || null,
        pixelId: String(r['pixelId'] ?? ''),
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
  route('post', '/fb-pixel-routes/:id/conditions', { perm: 'pixels.edit' }, ({ params, body }) => {
    const base = db.state.pixelRoutes.find((x) => x.id === Number(params['id']));
    if (!base) return fail(404, 'Rota não encontrada.');
    const values: string[] = Array.isArray(body?.matchValues) ? body.matchValues.map(String) : [];
    const created = values.map((v) => {
      const item: MockPixelRoute = { ...base, id: nextId(db.state.pixelRoutes), matchValue: v || null, createdAt: stamp(), updatedAt: stamp() };
      db.state.pixelRoutes.push(item);
      return publicRoute(item);
    });
    db.save();
    return ok({ routes: created }, 201);
  }),
  route('patch', '/fb-pixel-routes/:id', { perm: 'pixels.edit' }, ({ params, body }) => {
    const r = db.state.pixelRoutes.find((x) => x.id === Number(params['id']));
    if (!r) return fail(404, 'Rota não encontrada.');
    if (body?.funnel != null) r.funnel = String(body.funnel);
    if (body?.matchValue !== undefined) r.matchValue = body.matchValue || null;
    if (body?.pixelId != null) r.pixelId = String(body.pixelId);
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
    db.state.pixelRoutes = db.state.pixelRoutes.filter((x) => x.id !== Number(params['id']));
    db.save();
    return ok({ id: Number(params['id']) });
  }),

  // ----- Notas (permissão notas.* — substitui o e-mail fixo) -----
  route('get', '/panel-notes', { perm: 'notas.view' }, () => ok({ notes: db.state.notes })),
  route('post', '/panel-notes', { perm: 'notas.edit' }, ({ body }) => {
    const title = String(body?.title ?? '').trim() || 'Nova nota';
    const note = {
      id: nextId(db.state.notes),
      key: `${slugifyKey(title)}-${Date.now().toString(36)}`,
      title,
      content: String(body?.content ?? ''),
      createdAt: stamp(),
      updatedAt: stamp(),
    };
    db.state.notes.unshift(note);
    db.save();
    return ok({ note }, 201);
  }),
  route('patch', '/panel-notes/:key', { perm: 'notas.edit' }, ({ params, body }) => {
    const note = db.state.notes.find((n) => n.key === params['key']);
    if (!note) return fail(404, 'Nota não encontrada.');
    if (body?.title != null) note.title = String(body.title);
    if (body?.content != null) note.content = String(body.content);
    note.updatedAt = stamp();
    db.save();
    return ok({ note });
  }),
  route('delete', '/panel-notes/:key', { perm: 'notas.edit' }, ({ params }) => {
    db.state.notes = db.state.notes.filter((n) => n.key !== params['key']);
    db.save();
    return ok({ key: params['key'] });
  }),
];

