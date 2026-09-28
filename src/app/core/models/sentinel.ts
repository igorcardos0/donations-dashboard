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
  /**
   * Encerrado sem ter normalizado (tipo desligado, projeto fora da vigilância,
   * sem campanha no ar, observação encerrada). Ausente no backend antigo.
   */
  closedReason?: SentinelClosedReason | null;
}

export type SentinelClosedReason = 'signal_off' | 'project_off' | 'no_campaign' | 'launch_closed';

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
  /** false = a Sentinela está desligada (pelo interruptor ou pelo .env): nada é vigiado. */
  enabled: boolean;
  projects: {
    slug: string;
    name: string;
    level: 'ok' | SentinelSeverity;
    openAlerts: number;
    watching: number;
    /** Este projeto está no ar para a Sentinela (chave mestra ligada + interruptor do projeto). */
    watched: boolean;
  }[];
  api: { level: 'ok' | 'critical' } | null;
}

/** Interruptor da Sentinela: chave mestra (`*`) e os projetos com linha própria. */
export interface SentinelSettings {
  /**
   * SENTINEL_ENABLED=0 no servidor: trancada desligada, e o painel não liga.
   * Só quem tem acesso ao `.env` libera.
   */
  lockedOff: boolean;
  global: {
    enabled: boolean;
    /** true = ainda não há linha no banco; vale o padrão do `.env`. */
    fromEnv: boolean;
    updatedBy: string | null;
    updatedAt: string | null;
  };
  /** Só os projetos com escolha gravada; sem linha = vigiado, com a mestra ligada. */
  projects: { slug: string; enabled: boolean; updatedBy: string | null; updatedAt: string | null }[];
}

export interface SentinelSettingsResponse {
  settings: SentinelSettings;
  /** Só admin liga/desliga a chave mestra. */
  canEditGlobal: boolean;
  /** "O que vigiar". Ausente = backend ainda sem a escolha por tipo (só o liga/desliga). */
  watch?: SentinelWatch;
}

/** Desligado = não é avaliado; painel = aparece na Central sem mensagem; telegram = painel + mensagem no grupo. */
export type SentinelChannel = 'off' | 'panel' | 'telegram';

/** O que se escolhe por projeto: os tipos de alerta (menos `api_erros`, que é da chave mestra) e o modo lançamento. */
export type SentinelWatchKey = Exclude<SentinelSignal, 'api_erros'> | 'lancamento';

export interface SentinelQuietHours {
  /** "HH:MM" em São Paulo. */
  from: string;
  to: string;
}

export interface SentinelProjectWatch {
  slug: string;
  name: string;
  /** Escolha do projeto (a chave mestra vem à parte, em `settings.global`). */
  enabled: boolean;
  onlyActiveCampaign: boolean;
  channels: Record<SentinelWatchKey, SentinelChannel>;
  /** Última medida de "campanha no ar". null = não deu para medir. Instante real (UTC). */
  campaign: { active: boolean; checkouts: number; checkedAt: string } | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface SentinelWatch {
  /** Na ordem da tela, com o canal recomendado de cada um. */
  catalog: { key: SentinelWatchKey; recommended: SentinelChannel }[];
  /** "Campanha no ar" = pelo menos `minCheckouts` checkouts com utm_campaign nas últimas `hours` horas. */
  campaignRule: { hours: number; minCheckouts: number };
  /** `apiErrors` só vem para admin. */
  global: { quietHours: SentinelQuietHours | null; apiErrors: SentinelChannel | null };
  projects: SentinelProjectWatch[];
}

/** PUT /sentinel/settings/:slug de um projeto: só os campos que mudam. `channels: null` volta ao recomendado. */
export interface SentinelProjectPatch {
  enabled?: boolean;
  onlyActiveCampaign?: boolean;
  channels?: Partial<Record<SentinelWatchKey, SentinelChannel>> | null;
}

/** PUT /sentinel/settings/* (só admin). */
export interface SentinelGlobalPatch {
  enabled?: boolean;
  quietHours?: SentinelQuietHours | null;
  apiErrors?: SentinelChannel;
}
