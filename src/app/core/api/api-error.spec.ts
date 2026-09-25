import { HttpErrorResponse } from '@angular/common/http';
import { bodyMessage, toApiError } from './api-error';

describe('erros da API (formatos reais do backend)', () => {
  it('lê message, array do ValidationPipe e issues do zod', () => {
    expect(bodyMessage({ ok: false, error: 'EMAIL_TAKEN', message: 'Já existe um usuário com esse e-mail.' })).toBe('Já existe um usuário com esse e-mail.');
    expect(bodyMessage({ message: ['a', 'b'] })).toBe('a; b');
    expect(bodyMessage({ ok: false, error: 'VALIDATION', issues: [{ path: ['configs', 0, 'pixelKey'], message: 'Chave muito longa.' }] })).toBe('Chave muito longa.');
    expect(bodyMessage({ ok: false, error: 'VALIDATION' })).toBeNull();
  });

  it('cai na mensagem padrão pelo status', () => {
    const e = toApiError(new HttpErrorResponse({ status: 422, error: { ok: false, error: 'VALIDATION' } }));
    expect(e.code).toBe('validation');
    expect(e.message).toBe('Dados inválidos.');
  });
});
