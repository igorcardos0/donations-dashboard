import type { Funnel } from '@core/models';
import { db } from '../db/db';
import { now } from '../db/clock';
import { makeFunnel } from '../seed/projects';
import { fail, ok, route, visibleFunnels } from '../http';

const stamp = () => new Date(now()).toISOString();

/** Campos que o PATCH aceita (qualquer chave de UpdateFunnelPayload menos webhookSecret, tratado à parte). */
const READONLY: (keyof Funnel)[] = ['id', 'slug', 'funnelKey', 'icTableName', 'webhookTableName', 'icApiPath', 'createdAt'];

export const funnelHandlers = () => [
  route('get', '/funnels', { perm: ['abrigos.view', 'registros.view'] }, ({ user }) => ok({ funnels: visibleFunnels(user) })),
  route('get', '/metrics/funnels', { perm: ['metricas.view', 'metricas.campanhas'] }, ({ user }) =>
    ok({ funnels: visibleFunnels(user).map((f) => ({ slug: f.slug, name: f.name })) }),
  ),
  route('get', '/funnels/:slug', { perm: 'abrigos.view', scope: 'slug' }, ({ funnel }) => ok({ funnel })),
  route('get', '/funnels/:id/secret', { perm: 'abrigos.secret', scope: 'id' }, ({ funnel }) =>
    ok({ webhookSecret: db.state.secrets[funnel.id] ?? null }),
  ),
  route('post', '/funnels', { perm: 'abrigos.create' }, ({ body }) => {
    const slug = String(body?.slug ?? '').trim();
    const name = String(body?.name ?? '').trim();
    if (!name || !/^[a-z0-9-]{2,40}$/.test(slug)) return fail(400, 'Nome e identificador (a-z, 0-9 e hífen) são obrigatórios.');
    if (db.state.funnels.some((f) => f.slug === slug)) return fail(409, 'Já existe um projeto com esse identificador.');
    const id = Math.max(0, ...db.state.funnels.map((f) => f.id)) + 1;
    const { webhookSecret, ...rest } = body ?? {};
    const funnel = makeFunnel(id, slug, name, { ...rest, createdAt: stamp(), updatedAt: stamp() });
    db.state.funnels.push(funnel);
    if (webhookSecret) {
      db.state.secrets[id] = webhookSecret;
      funnel.webhookSecretPreview = `…${String(webhookSecret).slice(-4)}`;
    }
    db.save();
    return ok({ funnel }, 201);
  }),
  route('patch', '/funnels/:id', { perm: 'abrigos.edit', scope: 'id' }, ({ funnel, body }) => {
    const patch = { ...(body ?? {}) } as Record<string, unknown>;
    if ('webhookSecret' in patch) {
      const secret = patch['webhookSecret'];
      if (secret) {
        db.state.secrets[funnel.id] = String(secret);
        funnel.webhookSecretPreview = `…${String(secret).slice(-4)}`;
      }
      delete patch['webhookSecret'];
    }
    for (const key of READONLY) delete patch[key];
    Object.assign(funnel, patch, { updatedAt: stamp() });
    // Tokens: mantém o preview coerente com a biblioteca.
    const tokenPreview = (id: unknown) => db.state.utmifyTokens.find((t) => t.id === id)?.tokenPreview ?? null;
    funnel.utmifyTokenPreview = tokenPreview(funnel.utmifyTokenId);
    db.save();
    return ok({ funnel });
  }),
  route('delete', '/funnels/:id', { perm: 'abrigos.delete', scope: 'id' }, ({ funnel }) => {
    db.state.funnels = db.state.funnels.filter((f) => f.id !== funnel.id);
    db.save();
    return ok({ result: { id: funnel.id, slug: funnel.slug, deletedTable: funnel.icTableName } });
  }),
];
