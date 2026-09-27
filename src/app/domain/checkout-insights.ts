import type { CheckoutInsights, CheckoutMethodStat } from '@core/models';

/**
 * "Checkouts que mais convertem": linhas da tabela e sugestões a partir do
 * período, do histórico da própria página e das páginas dos outros projetos
 * da mesma região. Regras puras (a conta vem do backend).
 */

/** Abaixo disso a taxa oscila demais: a linha aparece, mas não entra em sugestão. */
export const CHECKOUT_MIN_SAMPLE = 30;

export interface CheckoutRow {
  key: string;
  /** "/luna" ou "/" (raiz). */
  path: string;
  domain: string;
  url: string | null;
  checkouts: number;
  paid: number;
  valueCents: number;
  conversion: number | null;
  historyConversion: number | null;
  /** Pontos percentuais contra o histórico da página (null = sem histórico suficiente). */
  historyDelta: number | null;
  /** Pontos percentuais contra a mediana da região. */
  regionDelta: number | null;
  lowSample: boolean;
}

export interface CheckoutSuggestion {
  tone: 'good' | 'warning' | 'info';
  text: string;
}

const rate = (paid: number, checkouts: number) => (checkouts > 0 ? paid / checkouts : null);
const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
export const regionLabel = (region: 'US' | 'BR') => (region === 'US' ? 'dos EUA' : 'do Brasil');

/** Com volume primeiro (maior conversão no topo), depois os de pouco volume. */
export function checkoutRows(ins: CheckoutInsights): CheckoutRow[] {
  const median = ins.benchmark?.median ?? null;
  const rows = ins.pages.map((p): CheckoutRow => {
    const conversion = rate(p.paid, p.checkouts);
    const historyConversion = p.history.checkouts >= CHECKOUT_MIN_SAMPLE ? rate(p.history.paid, p.history.checkouts) : null;
    const lowSample = p.checkouts < CHECKOUT_MIN_SAMPLE;
    return {
      key: `${p.domain}|${p.slug}`,
      path: p.slug ? `/${p.slug}` : '/',
      domain: p.domain,
      url: p.url,
      checkouts: p.checkouts,
      paid: p.paid,
      valueCents: p.valueCents,
      conversion,
      historyConversion,
      historyDelta: conversion !== null && historyConversion !== null && !lowSample ? conversion - historyConversion : null,
      regionDelta: conversion !== null && median !== null && !lowSample ? conversion - median : null,
      lowSample,
    };
  });
  return rows.sort((a, b) => Number(a.lowSample) - Number(b.lowSample) || (b.conversion ?? -1) - (a.conversion ?? -1) || b.checkouts - a.checkouts);
}

/** Nome do meio de pagamento escolhido no checkout. */
export const METHOD_LABELS: Record<string, string> = {
  pix_infopago: 'QR code Pix (InfoPago)',
  pix_woovi: 'QR code Pix (Woovi)',
  pix_transfeera: 'Pix (Transfeera)',
  pix_automatico: 'QR code Pix mensal (Pix Automático)',
  cartao: 'Cartão (GiveWP)',
  cartao_recorrente: 'Cartão mensal (GiveWP)',
  iugu: 'Iugu',
  pix_direto: 'Pix direto',
  sem_meio: 'Sem meio escolhido',
};
export const methodLabel = (m: string) => METHOD_LABELS[m] ?? m;

/** Como o pago do cartão pagou (vem do webhook do GiveWP). */
export function paidByLabel(gateway: string): string {
  const g = gateway.toLowerCase();
  if (g.includes('stripe')) return 'Stripe';
  if (g.includes('paypal')) return 'PayPal';
  return g === 'desconhecido' || !g ? 'não informado' : gateway;
}

export interface MethodRow {
  method: string;
  label: string;
  checkouts: number;
  paid: number;
  conversion: number | null;
  lowSample: boolean;
  /** "Stripe 70 · PayPal 12" (só cartão). */
  paidBy: string | null;
  best: boolean;
}

/**
 * Meios de uma página, do que mais converte para o que menos (com volume
 * primeiro). "Sem meio escolhido" vai por último: quem saiu antes de escolher.
 */
export function methodRows(methods: CheckoutMethodStat[]): MethodRow[] {
  const rows = methods
    .filter((m) => m.checkouts > 0)
    .map((m) => ({
      method: m.method,
      label: methodLabel(m.method),
      checkouts: m.checkouts,
      paid: m.paid,
      conversion: rate(m.paid, m.checkouts),
      lowSample: m.checkouts < CHECKOUT_MIN_SAMPLE,
      paidBy: m.paidBy.length ? m.paidBy.map((p) => `${paidByLabel(p.gateway)} ${p.paid}`).join(' · ') : null,
      best: false,
    }));
  const chosen = (r: MethodRow) => r.method !== 'sem_meio';
  rows.sort(
    (a, b) =>
      Number(!chosen(a)) - Number(!chosen(b)) || Number(a.lowSample) - Number(b.lowSample) || (b.conversion ?? -1) - (a.conversion ?? -1),
  );
  const top = rows.find((r) => chosen(r) && !r.lowSample);
  if (top && rows.filter((r) => chosen(r) && !r.lowSample).length > 1) top.best = true;
  return rows;
}

/** Até 4 sugestões, na ordem: quedas, o melhor checkout, meios de pagamento, realocação de tráfego, abaixo da região. */
export function checkoutSuggestions(ins: CheckoutInsights): CheckoutSuggestion[] {
  const rows = checkoutRows(ins).filter((r) => !r.lowSample && r.conversion !== null);
  if (!rows.length) {
    return ins.pages.length
      ? [{ tone: 'info', text: `Ainda com poucos dados para comparar (menos de ${CHECKOUT_MIN_SAMPLE} checkouts por página). Amplie o período.` }]
      : [];
  }
  const region = regionLabel(ins.region);
  const b = ins.benchmark;
  const out: CheckoutSuggestion[] = [];

  // Quedas contra o histórico da própria página (≥ 5 p.p. e ≥ 20% relativos).
  const drops = rows
    .filter((r) => r.historyDelta !== null && r.historyConversion! > 0 && r.historyDelta <= -0.05 && -r.historyDelta / r.historyConversion! >= 0.2)
    .sort((x, y) => x.historyDelta! - y.historyDelta!)
    .slice(0, 2);
  for (const r of drops) {
    out.push({
      tone: 'warning',
      text: `${r.path} (${r.domain}) caiu de ${pct(r.historyConversion!)} para ${pct(r.conversion!)} em relação aos 30 dias anteriores: confira a página (valor, botão, formulário) e a campanha que está chegando.`,
    });
  }

  const best = rows[0];
  const beatsRegion = b && best.conversion! >= b.p75;
  out.push({
    tone: 'good',
    text:
      `${best.path} (${best.domain}) é o checkout que mais converte: ${pct(best.conversion!)} (${best.paid} doações).` +
      (b ? (beatsRegion ? ` Está acima de 75% dos checkouts dos projetos ${region} (mediana ${pct(b.median)}).` : ` Mediana dos projetos ${region}: ${pct(b.median)}.`) : ''),
  });

  // Meio de pagamento que mais converte na página de maior volume com 2+ meios comparáveis.
  const byVolume = [...rows].sort((x, y) => y.checkouts - x.checkouts);
  for (const r of byVolume) {
    const page = ins.pages.find((p) => `${p.domain}|${p.slug}` === r.key);
    const ms = methodRows(page?.methods ?? []).filter((m) => m.method !== 'sem_meio' && !m.lowSample && m.conversion !== null);
    if (ms.length < 2) continue;
    const hi = ms[0];
    const lo = ms[ms.length - 1];
    const extra = Math.round((hi.conversion! - lo.conversion!) * lo.checkouts);
    if (hi.conversion! - lo.conversion! >= 0.1) {
      out.push({
        tone: 'info',
        text: `Em ${r.path}, ${hi.label} converte ${pct(hi.conversion!)} e ${lo.label} ${pct(lo.conversion!)}. Destacar ${hi.label} no checkout pode trazer até ~${extra} doações a mais no período.`,
      });
    }
    break;
  }

  // Realocar tráfego do pior (com volume) para o melhor.
  const worst = rows[rows.length - 1];
  if (worst !== best) {
    const gap = best.conversion! - worst.conversion!;
    const extra = Math.round(gap * worst.checkouts);
    if (gap >= 0.1 && extra >= 3) {
      out.push({
        tone: 'info',
        text: `Se o tráfego de ${worst.path} convertesse como ${best.path}, seriam ~${extra} doações a mais neste período. Vale testar mandar mais tráfego para ${best.path} ou levar para ${worst.path} o que ela tem de diferente.`,
      });
    }
  }

  // Abaixo da mediana da região (≥ 25% relativos), sem repetir quem já apareceu.
  if (b && b.median > 0) {
    const shown = new Set([...drops.map((d) => d.key), best.key]);
    const below = rows.filter((r) => !shown.has(r.key) && r.conversion! < b.median * 0.75).sort((x, y) => x.conversion! - y.conversion!)[0];
    if (below) {
      out.push({
        tone: 'warning',
        text: `${below.path} (${below.domain}) converte ${pct(below.conversion!)}, abaixo da mediana dos projetos ${region} (${pct(b.median)}, ${b.pages} checkouts comparados).`,
      });
    }
  }
  return out.slice(0, 4);
}
