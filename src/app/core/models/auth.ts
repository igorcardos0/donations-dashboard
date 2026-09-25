import type { CurrentUser } from './users';

/**
 * [novo] Contrato de login emitido pelo backend — ver docs/backend/01-mudancas-auth.md.
 * O token tem o mesmo formato do lib/session.ts do Next:
 *   base64url(JSON{email,iat,exp}) + "." + base64url(HMAC-SHA256(payloadB64, AUTH_SECRET))
 */
export type LoginRequest = {
  email: string;
  password: string;
  remember: boolean;
};

export type LoginResponse = {
  token: string;
  /** ISO 8601 (UTC). */
  expiresAt: string;
  user: CurrentUser;
};

export type SessionPayload = {
  email: string;
  iat: number;
  exp: number;
};
