import type { AppRedirectRecord } from '@core/models';

/**
 * Atribuição do app (redirect → doação). Porta de app-redirects.tsx.
 * O backend casa o pagamento pelo IP + plataforma numa janela de dias
 * ("fingerprint"), sempre com confiança baixa.
 */

export type AppStatus = 'paid' | 'paid_low' | 'pending';

export function appStatus(r: Pick<AppRedirectRecord, 'event' | 'confidence'>): AppStatus {
  if (r.event === 'paid') return r.confidence === 'low' ? 'paid_low' : 'paid';
  return 'pending';
}

export const APP_STATUS_LABEL: Record<AppStatus, string> = {
  paid: 'Doou',
  paid_low: 'Doou (baixa confiança)',
  pending: 'Pendente',
};

const PLATFORMS: Record<string, string> = { android: 'Android', ios: 'iOS', desktop: 'Computador' };

export function appPlatformLabel(platform: string | null): string {
  return platform ? (PLATFORMS[platform] ?? platform) : '—';
}

export const MATCH_LABEL: Record<string, string> = { fingerprint: 'IP + aparelho' };

export interface AppSummary {
  redirects: number;
  donated: number;
  /** Doaram ÷ redirects. */
  rate: number;
  valueCents: number;
}

export function appSummary(records: AppRedirectRecord[]): AppSummary {
  const donated = records.filter((r) => r.event === 'paid');
  return {
    redirects: records.length,
    donated: donated.length,
    rate: records.length ? donated.length / records.length : 0,
    valueCents: donated.reduce((acc, r) => acc + (r.amountCents ?? 0), 0),
  };
}
