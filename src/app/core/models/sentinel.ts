/**
 * Sentinela — contrato de /api/sentinel/* (backend: src/sentinel). Datas em
 * ISO de INSTANTE REAL (UTC): formatar com formatInstantSp, não com formatWall.
 */

export type SentinelSeverity = 'warning' | 'critical';

export type SentinelSignal =
  | 'checkouts_sem_pagamento'
  | 'pagamentos_parados'
  | 'gateway_parado'
  | 'webhook_erro'
  | 'identificacao_ruim'
  | 'valor_fora'
  | 'envio_falhando'
  | 'pico_checkouts'
  | 'api_erros'
  | 'pagina_atrito'
  | 'recorrencia_recusas'
  | 'pagina_fora';

export interface SentinelAlert {
  id: number;
  slug: string;
  signal: SentinelSignal;
  /** Recorte ("" = projeto; "gateway:woovi", "utmify", "page:dominio/slug", "url:https://…"). */
  scope: string;
  severity: SentinelSeverity;
  status: 'open' | 'resolved';
  title: string;
  details: string[];
  numbers: Record<string, number | string | null>;
  launchId: number | null;
  firstSeenAt: string;
  openedAt: string | null;
  lastSeenAt: string;
  resolvedAt: string | null;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  silencedUntil: string | null;
}

export type LaunchMilestoneKey = '15m' | '1h' | '6h' | '24h';

export interface LaunchMilestone {
  key: LaunchMilestoneKey;
  at: string;
  verdict: 'ok' | 'attention';
  summary: string;
  lines: string[];
  numbers: Record<string, number | string | null>;
}

export interface SentinelCheck {
  ok: boolean;
  status: number | null;
  ms: number | null;
  problems: string[];
  checkedAt: string;
}

export interface SentinelLaunch {
  id: number;
  slug: string;
  url: string;
  pageDomain: string;
  pageSlug: string;
  source: 'auto' | 'manual';
  status: 'watching' | 'done' | 'closed';
  verdict: 'ok' | 'attention' | null;
  reference: { checkouts: number; paid: number; source: 'irmas' | 'projeto' } | null;
  milestones: LaunchMilestone[];
  startedAt: string;
  endsAt: string;
  closedAt: string | null;
  createdBy: string | null;
  lastCheck: SentinelCheck | null;
}

export interface SentinelLaunchDetail {
  launch: SentinelLaunch;
  checks: SentinelCheck[];
  alerts: SentinelAlert[];
}

export interface SentinelStatus {
  /** false = SENTINEL_ENABLED desligado no servidor (nada é vigiado). */
  enabled: boolean;
  projects: { slug: string; name: string; level: 'ok' | SentinelSeverity; openAlerts: number; watching: number }[];
  api: { level: 'ok' | 'critical' } | null;
}
