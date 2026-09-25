import type { PaidBreakdownSummary, RecordsSummary } from '@core/models';

/**
 * Fórmulas dos indicadores (portadas de records-table.tsx, linhas ~2082-2251).
 */

/** Checkouts iniciados = pendentes + pagos pelo checkout (com lead_id real). */
export function checkoutsStarted(s: RecordsSummary): number {
  return s.icCount + s.paidFunnelCount;
}

/**
 * Conversão do checkout, em %: paidFunnelCount / (icCount + paidFunnelCount).
 * Deixa de fora Pix direto, parcelas recorrentes e renovações do GiveWP, porque os
 * lead_ids desses são sintéticos (não passaram pelo checkout).
 */
export function checkoutConversion(s: RecordsSummary): number | null {
  const base = checkoutsStarted(s);
  return base > 0 ? (s.paidFunnelCount / base) * 100 : null;
}

/** Ticket médio sem a taxa de custos: (paidValue − taxas) / paidCount. */
export function averageTicket(s: RecordsSummary, b: PaidBreakdownSummary | null | undefined): number | null {
  if (s.paidCount <= 0) return null;
  const fees = (b?.feeValueCents ?? 0) / 100;
  return (s.paidValue - fees) / s.paidCount;
}

export type CompositionSlice = {
  key: 'checkout' | 'direct' | 'recurring';
  label: string;
  count: number;
  valueCents: number;
  pctCount: number;
  pctValue: number;
};

/**
 * Composição das doações pagas. "Pelo checkout e outros" é o restante
 * (clamp ≥ 0), já que Pix direto e recorrência são subconjuntos do total.
 */
export function composition(b: PaidBreakdownSummary): CompositionSlice[] {
  const total = b.paidTotal;
  const totalValue = b.paidValueCents;
  const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
  const otherCount = Math.max(0, total - b.directPixCount - b.recurringCount);
  const otherValue = Math.max(0, totalValue - b.directPixValueCents - b.recurringValueCents);
  const slices: Omit<CompositionSlice, 'pctCount' | 'pctValue'>[] = [
    { key: 'checkout', label: 'Pelo checkout e outros', count: otherCount, valueCents: otherValue },
    { key: 'direct', label: 'Pix direto', count: b.directPixCount, valueCents: b.directPixValueCents },
    { key: 'recurring', label: 'Recorrente', count: b.recurringCount, valueCents: b.recurringValueCents },
  ];
  return slices.map((s) => ({ ...s, pctCount: pct(s.count, total), pctValue: pct(s.valueCents, totalValue) }));
}

/** % das doações pagas em que o doador cobriu a taxa. */
export function feeCoveredShare(b: PaidBreakdownSummary): number | null {
  return b.paidTotal > 0 ? (b.feeCoveredCount / b.paidTotal) * 100 : null;
}

/** Variação percentual entre períodos; null quando não há base. */
export function deltaPct(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

/** Diferença em pontos percentuais (para taxas). */
export function deltaPp(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null) return null;
  return current - previous;
}
