import { passwordIssues } from '@domain/password-rules';
import { db } from '../db/db';
import { now } from '../db/clock';
import { PERMISSIONS_CATALOG, type MockUser } from '../seed/users';
import { currentUser, fail, ok, publicUser, route } from '../http';

const stamp = () => new Date(now()).toISOString();

function findUser(id: string): MockUser | undefined {
  return db.state.users.find((u) => u.id === Number(id));
}

/** Mesma regra do backend (users.service): sempre sobra ao menos um admin ativo. */
function isLastActiveAdmin(target: MockUser): boolean {
  return target.isAdmin && target.isActive && !db.state.users.some((u) => u.id !== target.id && u.isAdmin && u.isActive);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const userHandlers = () => [
  route('get', '/users/me', {}, ({ user }) => ok({ user: currentUser(user) })),
  route('get', '/users/permissions-catalog', {}, () => ok({ groups: PERMISSIONS_CATALOG })),
  route('get', '/users', { perm: 'usuarios.view' }, () => ok({ users: db.state.users.map(publicUser) })),
  route('post', '/users', { perm: 'usuarios.create' }, ({ body, user }) => {
    const email = String(body?.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email)) return fail(400, 'Informe um e-mail válido.');
    if (db.state.users.some((u) => u.email.toLowerCase() === email)) return fail(409, 'Já existe um usuário com esse e-mail.');
    const issues = passwordIssues(String(body?.password ?? ''));
    if (issues.length) return fail(400, issues.join(' '));
    if (body?.isAdmin && !user.isAdmin) return fail(403, 'Apenas administradores podem conceder acesso de admin.');
    const created: MockUser = {
      id: Math.max(0, ...db.state.users.map((u) => u.id)) + 1,
      email,
      name: body?.name ?? null,
      password: body.password,
      isAdmin: !!body?.isAdmin,
      isActive: body?.isActive !== false,
      lastLoginAt: null,
      createdAt: stamp(),
      updatedAt: stamp(),
      permissions: [],
      funnelIds: [],
    };
    db.state.users.push(created);
    db.save();
    return ok({ user: publicUser(created) }, 201);
  }),
  route('patch', '/users/:id', { perm: 'usuarios.edit' }, ({ params, body, user }) => {
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    if (body?.isAdmin !== undefined && !user.isAdmin) return fail(403, 'Apenas administradores podem alterar o acesso de admin.');
    if ((body?.isAdmin === false || body?.isActive === false) && isLastActiveAdmin(target)) {
      return fail(403, 'Não é possível: este é o último administrador ativo. Promova outro antes.');
    }
    if (body?.email != null) {
      const email = String(body.email).trim().toLowerCase();
      if (!EMAIL.test(email)) return fail(400, 'Informe um e-mail válido.');
      if (db.state.users.some((u) => u.id !== target.id && u.email.toLowerCase() === email)) return fail(409, 'Já existe um usuário com esse e-mail.');
    }
    Object.assign(target, {
      ...(body?.email != null ? { email: String(body.email).toLowerCase() } : {}),
      ...(body?.name !== undefined ? { name: body.name } : {}),
      ...(body?.isAdmin != null ? { isAdmin: !!body.isAdmin } : {}),
      ...(body?.isActive != null ? { isActive: !!body.isActive } : {}),
      updatedAt: stamp(),
    });
    db.save();
    return ok({ user: publicUser(target) });
  }),
  route('delete', '/users/:id', { perm: 'usuarios.delete' }, ({ params, user }) => {
    if (Number(params['id']) === user.id) return fail(400, 'Você não pode excluir a própria conta.');
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    if (isLastActiveAdmin(target)) return fail(403, 'Não é possível: este é o último administrador ativo. Promova outro antes.');
    db.state.users = db.state.users.filter((u) => u.id !== Number(params['id']));
    db.save();
    return ok({ id: Number(params['id']) });
  }),
  route('patch', '/users/:id/password', {}, ({ params, body, user }) => {
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    const self = target.id === user.id;
    if (!self && !(user.isAdmin || user.permissions.includes('usuarios.password'))) return fail(403, 'Você só pode alterar a sua própria senha.');
    const issues = passwordIssues(String(body?.password ?? ''));
    if (issues.length) return fail(400, issues.join(' '));
    target.password = body.password;
    target.updatedAt = stamp();
    db.save();
    return ok({ id: target.id });
  }),
  route('put', '/users/:id/permissions', {}, ({ params, body, user }) => {
    if (!user.isAdmin) return fail(403, 'Apenas administradores podem executar esta ação.');
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    const known = new Set(PERMISSIONS_CATALOG.flatMap((g) => g.permissions.map((p) => p.key)));
    const permissions: string[] = [...new Set<string>(Array.isArray(body?.permissions) ? body.permissions.map(String) : [])];
    const unknown = permissions.filter((p) => !known.has(p));
    if (unknown.length) return fail(400, `Permissão desconhecida: ${unknown.join(', ')}`);
    target.permissions = permissions;
    target.updatedAt = stamp();
    db.save();
    return ok({ user: publicUser(target) });
  }),
  route('put', '/users/:id/funnels', {}, ({ params, body, user }) => {
    if (!user.isAdmin) return fail(403, 'Apenas administradores podem executar esta ação.');
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    const existing = new Set(db.state.funnels.map((f) => f.id));
    target.funnelIds = [...new Set<number>(Array.isArray(body?.funnelIds) ? body.funnelIds.map(Number) : [])].filter((id) => existing.has(id));
    target.updatedAt = stamp();
    db.save();
    return ok({ user: publicUser(target) });
  }),
];
