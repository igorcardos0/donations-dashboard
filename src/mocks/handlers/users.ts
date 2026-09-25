import { passwordIssues } from '@domain/password-rules';
import { db } from '../db/db';
import { now } from '../db/clock';
import { PERMISSIONS_CATALOG, type MockUser } from '../seed/users';
import { currentUser, fail, ok, publicUser, route } from '../http';

const stamp = () => new Date(now()).toISOString();

function findUser(id: string): MockUser | undefined {
  return db.state.users.find((u) => u.id === Number(id));
}

export const userHandlers = () => [
  route('get', '/users/me', {}, ({ user }) => ok({ user: currentUser(user) })),
  route('get', '/users/permissions-catalog', {}, ({ user }) =>
    user.isAdmin ? ok({ groups: PERMISSIONS_CATALOG }) : fail(403, 'Apenas administradores.'),
  ),
  route('get', '/users', { perm: 'usuarios.view' }, () => ok({ users: db.state.users.map(publicUser) })),
  route('post', '/users', { perm: 'usuarios.create' }, ({ body, user }) => {
    const email = String(body?.email ?? '').trim().toLowerCase();
    if (!email) return fail(400, 'Informe o e-mail.');
    if (db.state.users.some((u) => u.email.toLowerCase() === email)) return fail(409, 'Já existe um usuário com esse e-mail.');
    const issues = passwordIssues(String(body?.password ?? ''));
    if (issues.length) return fail(400, issues.join(' '));
    if (body?.isAdmin && !user.isAdmin) return fail(403, 'Só administradores criam administradores.');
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
  route('patch', '/users/:id', { perm: 'usuarios.edit' }, ({ params, body }) => {
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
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
    db.state.users = db.state.users.filter((u) => u.id !== Number(params['id']));
    db.save();
    return ok({ id: Number(params['id']) });
  }),
  route('patch', '/users/:id/password', {}, ({ params, body, user }) => {
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    const self = target.id === user.id;
    if (!self && !(user.isAdmin || user.permissions.includes('usuarios.password'))) return fail(403, 'Sem permissão para redefinir senhas.');
    const issues = passwordIssues(String(body?.password ?? ''));
    if (issues.length) return fail(400, issues.join(' '));
    target.password = body.password;
    target.updatedAt = stamp();
    db.save();
    return ok({ id: target.id });
  }),
  route('put', '/users/:id/permissions', {}, ({ params, body, user }) => {
    if (!user.isAdmin) return fail(403, 'Apenas administradores.');
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    target.permissions = Array.isArray(body?.permissions) ? body.permissions.map(String) : [];
    target.updatedAt = stamp();
    db.save();
    return ok({ user: publicUser(target) });
  }),
  route('put', '/users/:id/funnels', {}, ({ params, body, user }) => {
    if (!user.isAdmin) return fail(403, 'Apenas administradores.');
    const target = findUser(params['id']);
    if (!target) return fail(404, 'Usuário não encontrado.');
    target.funnelIds = Array.isArray(body?.funnelIds) ? body.funnelIds.map(Number) : [];
    target.updatedAt = stamp();
    db.save();
    return ok({ user: publicUser(target) });
  }),
];
