/**
 * Formatação monetária. A UI é pt-BR para todas as moedas ("R$ 1.234,56",
 * "US$ 12,00"). Projetos estrangeiros somam na moeda deles (USD); o ≈R$ é só
 * exibição, com a cotação que vem do backend (`brlRate`).
 */
const moneyFormatters = new Map<string, Intl.NumberFormat>();
const compactFormatters = new Map<string, Intl.NumberFormat>();

function safeCurrency(currency: string | null | undefined): string {
  return currency && /^[A-Z]{3}$/.test(currency) ? currency : 'BRL';
}

export function formatMoney(value: number | null | undefined, currency?: string | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const cur = safeCurrency(currency);
  let f = moneyFormatters.get(cur);
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cur });
    moneyFormatters.set(cur, f);
  }
  return f.format(value);
}

/** Valor compacto para eixos e rótulos curtos ("R$ 12,4 mil"). */
export function formatMoneyCompact(value: number, currency?: string | null): string {
  const cur = safeCurrency(currency);
  let f = compactFormatters.get(cur);
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: cur,
      notation: 'compact',
      maximumFractionDigits: 1,
    });
    compactFormatters.set(cur, f);
  }
  return f.format(value);
}

export function formatCents(cents: number | null | undefined, currency?: string | null): string {
  if (cents == null) return '—';
  return formatMoney(cents / 100, currency);
}

/** "≈ R$ 1.234,56" para moeda estrangeira; null quando não há cotação ou já é BRL. */
export function brlEquivalent(value: number, currency: string | null | undefined, rate: number | null): string | null {
  if (rate == null || safeCurrency(currency) === 'BRL') return null;
  return `≈ ${formatMoney(value * rate, 'BRL')}`;
}

const intFormatter = new Intl.NumberFormat('pt-BR');
const pctFormatter1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatInt(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return intFormatter.format(value);
}

/** Percentual com 1 casa ("22,4%"). `value` já em 0..100. */
export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const f =
    digits === 1
      ? pctFormatter1
      : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${f.format(value)}%`;
}

/** Valor em unidades da moeda de um registro (amountCents tem precedência). */
export function recordValue(record: { amount: string | null; amountCents: number | null }): number | null {
  if (record.amountCents != null) return record.amountCents / 100;
  if (record.amount == null) return null;
  const n = Number(record.amount);
  return Number.isFinite(n) ? n : null;
}
