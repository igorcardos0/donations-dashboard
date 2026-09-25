/**
 * Interpreta o valor digitado (reais). Com vírgula, "." é milhar e "," decimal
 * ("1.234,56"); sem vírgula, "." é o decimal ("30" ou "30.00"). Null se vazio
 * ou não numérico. Porta de records-table.tsx (parseAmount).
 */
export function parseAmount(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(normalized.replace(/^R\$\s*/, ''));
  return Number.isFinite(n) ? n : null;
}

/** Valor no formato de edição pt-BR ("30,00"). Vazio quando não há valor. */
export function amountToInput(amount: string | number | null | undefined): string {
  if (amount == null || amount === '') return '';
  const n = Number(amount);
  if (!Number.isFinite(n)) return '';
  return n.toFixed(2).replace('.', ',');
}
