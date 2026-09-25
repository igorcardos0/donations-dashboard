/**
 * Emissão e verificação do token de sessão NO MESMO FORMATO do lib/session.ts do
 * Next (e do que o backend deve emitir — docs/backend/01-mudancas-auth.md):
 *   base64url(JSON{email,iat,exp}) + "." + base64url(HMAC-SHA256(payloadB64, SECRET))
 */
import { now } from './clock';

const SECRET = 'mock-dev-secret-nao-usar-em-producao';
const enc = new TextEncoder();
const dec = new TextDecoder();

export const SESSION_MAX_AGE = 60 * 60 * 12;
export const SESSION_REMEMBER_MAX_AGE = 60 * 60 * 24 * 30;

function toB64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromB64Url(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

let keyPromise: Promise<CryptoKey> | null = null;
function key(): Promise<CryptoKey> {
  keyPromise ??= crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
  return keyPromise;
}

export async function createToken(email: string, maxAge: number): Promise<{ token: string; exp: number }> {
  const iat = Math.floor(now() / 1000);
  const exp = iat + maxAge;
  const payload = toB64Url(enc.encode(JSON.stringify({ email, iat, exp })));
  const sig = await crypto.subtle.sign('HMAC', await key(), enc.encode(payload));
  return { token: `${payload}.${toB64Url(new Uint8Array(sig))}`, exp };
}

export async function verifyToken(token: string | null | undefined): Promise<{ email: string; iat: number; exp: number } | null> {
  if (!token) return null;
  const [payload, signature, ...rest] = token.split('.');
  if (!payload || !signature || rest.length) return null;
  try {
    const valid = await crypto.subtle.verify('HMAC', await key(), fromB64Url(signature), enc.encode(payload));
    if (!valid) return null;
    const data = JSON.parse(dec.decode(fromB64Url(payload)));
    if (typeof data.email !== 'string' || typeof data.exp !== 'number' || typeof data.iat !== 'number') return null;
    if (data.exp <= Math.floor(now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}
