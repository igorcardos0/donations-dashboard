import type { Confidence, SegmentRow } from '@core/models';

/**
 * Leitura dos resultados da Análise (porta de metrics-view.tsx). O cálculo
 * fica no backend; aqui só o que decide o que mostrar.
 */

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  alta: 'confirmado',
  media: 'provável',
  ruido: 'pode ser acaso',
};

/** Ganho que dá para afirmar: o maior entre "vs resto" e "vs melhor par", ignorando o que pode ser acaso. */
export function confidentGain(s: SegmentRow): { paid: number; valueCents: number; vsPeer: boolean } {
  const restPaid = s.confidence !== 'ruido' ? s.potentialPaid : 0;
  const peerPaid = s.peerConfidence !== 'ruido' ? s.peerPotentialPaid : 0;
  if (peerPaid >= restPaid && peerPaid > 0) return { paid: peerPaid, valueCents: s.peerPotentialValueCents, vsPeer: true };
  return { paid: restPaid, valueCents: restPaid ? s.potentialValueCents : 0, vsPeer: false };
}

export function recoverableTotal(segments: SegmentRow[]): { paid: number; valueCents: number; problems: number } {
  return segments.reduce(
    (acc, s) => {
      const g = confidentGain(s);
      return { paid: acc.paid + g.paid, valueCents: acc.valueCents + g.valueCents, problems: acc.problems + (s.action ? 1 : 0) };
    },
    { paid: 0, valueCents: 0, problems: 0 },
  );
}

/** Diferença em pontos percentuais, com sinal: -3,2 pp. */
export function formatPp(delta: number): string {
  const v = delta * 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pp`;
}

export interface Comparison {
  /** Texto principal ("−3,2 pp") ou null quando saudável. */
  delta: string | null;
  /** Contra quem comparou e com que certeza. */
  detail: string;
  bad: boolean;
}

/** Coluna "Comparado com" da tabela de públicos. */
export function comparisonOf(s: SegmentRow, pct: (v: number) => string): Comparison {
  if (!s.action) {
    const detail = !s.peerAvailable ? 'sem par para comparar' : s.delta >= 0 ? 'acima da média — saudável' : 'diferença pode ser acaso';
    return { delta: null, detail, bad: false };
  }
  const usePeer = s.peerConfidence !== 'ruido' && s.peerPotentialPaid >= s.potentialPaid && !!s.peerLabel;
  return usePeer
    ? { delta: formatPp(s.peerDelta), detail: `vs ${s.peerLabel} (${pct(s.peerConversion)}) · ${CONFIDENCE_LABEL[s.peerConfidence]}`, bad: true }
    : { delta: formatPp(s.delta), detail: `vs resto do tráfego (${pct(s.restConversion)}) · ${CONFIDENCE_LABEL[s.confidence]}`, bad: true };
}

/** "vs média": +12% / −30%. */
export function formatIndex(index: number): string {
  const v = Math.round((index - 1) * 100);
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}%`;
}

export const OUT_OF_BASE = (value: string) => value === 'sem_ua' || value === '' || value === 'bot';
