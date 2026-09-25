import { db } from '../db/db';
import { now } from '../db/clock';
import { SESSION_MAX_AGE, SESSION_REMEMBER_MAX_AGE, createToken } from '../db/token';
import { currentUser, fail, ok, route } from '../http';

/** POST /auth/login e /auth/logout — contrato novo (docs/backend/01-mudancas-auth.md). */
export const authHandlers = () => [
  route('post', '/auth/login', { auth: false, chaos: false }, async ({ body }) => {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    if (!email || !password) return fail(400, 'Informe e-mail e senha.');
    const user = db.state.users.find((u) => u.email.toLowerCase() === email);
    if (!user || user.password !== password || !user.isActive) return fail(401, 'E-mail ou senha inválidos.');
    const { token, exp } = await createToken(user.email, body?.remember ? SESSION_REMEMBER_MAX_AGE : SESSION_MAX_AGE);
    user.lastLoginAt = new Date(now()).toISOString();
    db.save();
    return ok({ token, expiresAt: new Date(exp * 1000).toISOString(), user: currentUser(user) });
  }),
  route('post', '/auth/logout', { auth: false, chaos: false }, () => ok()),
];
