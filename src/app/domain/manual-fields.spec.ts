import type { ManualField, ManualRecord } from '@core/models';
import { buildManualValues, coerceManualValue, displayManualValue, fieldKeyFor, maskCnpj, maskCurrency, manualHaystack, sumField } from './manual-fields';

const f = (type: ManualField['type'], p: Partial<ManualField> = {}): ManualField => ({ id: 1, key: 'k', label: 'Campo', type, position: 1, required: false, ...p });

describe('registros manuais', () => {
  it('chave gerada do nome', () => {
    expect(fieldKeyFor('Valor doado (R$)')).toBe('valor_doado_r');
    expect(fieldKeyFor('2 via')).toBe('f_2_via');
    expect(fieldKeyFor('!!!')).toBe('campo');
  });

  it('converte como o backend', () => {
    expect(coerceManualValue(f('number'), 'R$ 1.234,56')).toEqual({ ok: true, value: 1234.56 });
    expect(coerceManualValue(f('number'), 'abc')).toEqual({ ok: false, error: 'O campo "Campo" deve ser um número.' });
    expect(coerceManualValue(f('boolean'), 'Sim')).toEqual({ ok: true, value: true });
    expect(coerceManualValue(f('cnpj'), '12.345.678/0001-90')).toEqual({ ok: true, value: '12345678000190' });
    expect(coerceManualValue(f('cnpj'), '123').ok).toBe(false);
    expect(coerceManualValue(f('whatsapp'), '+55 (11) 98765-4321')).toEqual({ ok: true, value: '11987654321' });
    expect(coerceManualValue(f('text'), '  ')).toEqual({ ok: true, value: null });
  });

  it('obrigatório vazio e valores montados', () => {
    const fields = [f('text', { key: 'nome', label: 'Nome', required: true }), f('number', { key: 'valor', label: 'Valor' })];
    expect(buildManualValues(fields, { nome: '', valor: '10,00' })).toEqual({ values: { valor: 10 }, errors: { nome: 'O campo "Nome" é obrigatório.' } });
  });

  it('máscaras, exibição, soma e busca', () => {
    expect(maskCnpj('12345678000190')).toBe('12.345.678/0001-90');
    expect(maskCnpj('12345')).toBe('12.345');
    expect(maskCurrency('1234')).toMatch(/12,34/);
    expect(displayManualValue(f('cnpj'), 'chave@pix.com')).toBe('chave@pix.com');
    expect(displayManualValue(f('whatsapp'), '11987654321')).toBe('(11) 98765-4321');
    expect(displayManualValue(f('boolean'), false)).toBe('Não');
    const recs: ManualRecord[] = [
      { id: 1, createdAt: '', data: { k: 10 } },
      { id: 2, createdAt: '', data: { k: 'x' } },
    ];
    expect(sumField(recs, 'k')).toBe(10);
    expect(manualHaystack([f('cnpj')], { id: 1, createdAt: '', data: { k: '12345678000190' } }, '')).toContain('12.345.678/0001-90');
  });
});
