import { createToken, verifyToken } from './token';

describe('token de sessão (mesmo formato do lib/session.ts)', () => {
  it('emite e verifica', async () => {
    const { token, exp } = await createToken('admin@demo.local', 60);
    const [payload, sig] = token.split('.');
    expect(payload).toBeTruthy();
    expect(sig).toBeTruthy();
    const data = await verifyToken(token);
    expect(data?.email).toBe('admin@demo.local');
    expect(data?.exp).toBe(exp);
  });

  it('rejeita assinatura adulterada e formato inválido', async () => {
    const { token } = await createToken('admin@demo.local', 60);
    expect(await verifyToken(token.slice(0, -2) + 'xx')).toBeNull();
    expect(await verifyToken('abc')).toBeNull();
    expect(await verifyToken(null)).toBeNull();
  });

  it('rejeita token expirado', async () => {
    const { token } = await createToken('admin@demo.local', -10);
    expect(await verifyToken(token)).toBeNull();
  });
});
