import type { ManualField, ManualFieldType, ManualRecord } from '@core/models';
import { formatMoney } from './money';
import { maskPhone } from './phone';

/**
 * Campos dos registros manuais — regras do backend (manual-records.service:
 * coerce, slugifyKey) e da exibição do painel antigo (manual-records.tsx).
 */

export const FIELD_TYPES: { value: ManualFieldType; label: string }[] = [
  { value: 'text', label: 'Texto' },
  { value: 'number', label: 'Valor (R$)' },
  { value: 'boolean', label: 'Sim/Não' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'whatsapp', label: 'WhatsApp' },
];

export function fieldTypeLabel(type: ManualFieldType): string {
  return FIELD_TYPES.find((t) => t.value === type)?.label ?? type;
}

/** Chave gerada do nome: "Valor doado" → "valor_doado"; nunca começa com número. */
export function fieldKeyFor(label: string): string {
  const base = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base.replace(/^([^a-z])/, 'f_$1') || 'campo';
}

const digits = (v: string) => v.replace(/\D/g, '');

/** WhatsApp: só dígitos, sem o 55 do Brasil na frente. */
export function whatsappDigits(raw: string): string {
  let d = digits(raw);
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  return d.slice(0, 11);
}

export type Coerced = { ok: true; value: string | number | boolean | null } | { ok: false; error: string };

/** Converte e valida o valor digitado, como o backend faz ao salvar. `null` = vazio. */
export function coerceManualValue(field: Pick<ManualField, 'type' | 'label'>, raw: unknown): Coerced {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  switch (field.type) {
    case 'number': {
      if (typeof raw === 'number') return { ok: true, value: Number.isFinite(raw) ? raw : null };
      const s = String(raw).trim().replace(/[R$\s]/g, '');
      if (!s) return { ok: true, value: null };
      const n = Number(s.replace(/\./g, '').replace(',', '.'));
      return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, error: `O campo "${field.label}" deve ser um número.` };
    }
    case 'boolean':
      if (typeof raw === 'boolean') return { ok: true, value: raw };
      return { ok: true, value: ['sim', 'true', '1', 'yes', 'y'].includes(String(raw).trim().toLowerCase()) };
    case 'cnpj': {
      const d = digits(String(raw));
      if (!d) return { ok: true, value: null };
      return d.length === 14 ? { ok: true, value: d } : { ok: false, error: `O campo "${field.label}" deve ter 14 dígitos (CNPJ).` };
    }
    case 'whatsapp': {
      let d = digits(String(raw));
      if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
      if (!d) return { ok: true, value: null };
      return d.length === 10 || d.length === 11 ? { ok: true, value: d } : { ok: false, error: `O campo "${field.label}" deve ter DDD + número (10 ou 11 dígitos).` };
    }
    default: {
      const s = String(raw).trim().slice(0, 1000);
      return { ok: true, value: s || null };
    }
  }
}

/** Valida e monta os valores de um registro novo. Erros por chave do campo. */
export function buildManualValues(fields: ManualField[], raw: Record<string, unknown>): { values: Record<string, unknown>; errors: Record<string, string> } {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const c = coerceManualValue(f, raw[f.key]);
    if (!c.ok) errors[f.key] = c.error;
    else if (c.value === null || c.value === '') {
      if (f.required) errors[f.key] = `O campo "${f.label}" é obrigatório.`;
    } else values[f.key] = c.value;
  }
  return { values, errors };
}

/** Máscara progressiva de CNPJ: 00.000.000/0000-00. */
export function maskCnpj(raw: string): string {
  const d = digits(raw).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** Valor digitado em centavos → "R$ 12,34" (máscara de moeda). */
export function maskCurrency(raw: string): string {
  const d = digits(raw);
  return d ? formatMoney(Number(d) / 100, 'BRL') : '';
}

/** Valor para exibir na tabela (valores antigos fora do formato aparecem como vieram). */
export function displayManualValue(field: Pick<ManualField, 'type'>, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  switch (field.type) {
    case 'number': {
      const n = Number(value);
      return Number.isFinite(n) ? formatMoney(n, 'BRL') : String(value);
    }
    case 'cnpj':
      return digits(String(value)).length === 14 ? maskCnpj(String(value)) : String(value);
    case 'whatsapp': {
      const d = whatsappDigits(String(value));
      return d.length === 10 || d.length === 11 ? maskPhone(d) : String(value);
    }
    default:
      return String(value);
  }
}

/** Soma de um campo numérico (valores inválidos contam 0). */
export function sumField(records: ManualRecord[], key: string): number {
  return records.reduce((acc, r) => {
    const n = Number(r.data[key]);
    return acc + (Number.isFinite(n) ? n : 0);
  }, 0);
}

/** Texto de busca: valor exibido e valor cru de cada campo (acha CNPJ com ou sem máscara). */
export function manualHaystack(fields: ManualField[], r: ManualRecord, dateText: string): string {
  return [dateText, ...fields.flatMap((f) => [displayManualValue(f, r.data[f.key]), String(r.data[f.key] ?? '')])].join(' ').toLowerCase();
}
