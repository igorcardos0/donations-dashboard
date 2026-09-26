import type { LaunchMilestone, LaunchMilestoneKey, SentinelAlert, SentinelLaunch, SentinelSettings, SentinelSignal } from '@core/models';

/** Nome de cada sinal da Sentinela na interface (docs/futuro/03 §1). */
export const SIGNAL_LABELS: Record<SentinelSignal, string> = {
  checkouts_sem_pagamento: 'Checkouts sem pagamento',
  pagamentos_parados: 'Pagamentos parados',
  gateway_parado: 'Meio de pagamento parado',
  webhook_erro: 'Webhook com erro',
  identificacao_ruim: 'Identificação só pelo nome',
  valor_fora: 'Valor fora do normal',
  envio_falhando: 'Envio para Utmify/Meta falhando',
  pico_checkouts: 'Pico de checkouts',
  api_erros: 'Erros na API',
  pagina_atrito: 'Atrito na página (Clarity)',
  recorrencia_recusas: 'Recusas na recorrência',
  pagina_fora: 'Página fora do ar',
};

export function signalLabel(signal: string): string {
  return SIGNAL_LABELS[signal as SentinelSignal] ?? signal;
}

/** Marcos do modo lançamento, na ordem, com o minuto em que vencem. */
export const LAUNCH_MILESTONES: { key: LaunchMilestoneKey; minutes: number; label: string; question: string }[] = [
  { key: '15m', minutes: 15, label: '15 min', question: 'Página no ar? Chegou o primeiro checkout? E o primeiro pago?' },
  { key: '1h', minutes: 60, label: '1 h', question: 'Conversão dentro da referência? Envios para Utmify e Meta saindo?' },
  { key: '6h', minutes: 360, label: '6 h', question: 'Erros de JavaScript ou cliques de raiva (Clarity)? Página estável?' },
  { key: '24h', minutes: 1440, label: '24 h', question: 'Parecer final: saudável ou precisa de atenção.' },
];

export type MilestoneState =
  | { kind: 'done'; milestone: LaunchMilestone }
  | { kind: 'next'; dueAt: number }
  | { kind: 'pending'; dueAt: number }
  | { kind: 'skipped' };

/** Estado de cada marco: feito, o próximo, pendente ou pulado (observação encerrada antes). */
export function milestoneStates(launch: Pick<SentinelLaunch, 'milestones' | 'startedAt' | 'status'>): { key: LaunchMilestoneKey; label: string; question: string; state: MilestoneState }[] {
  const start = new Date(launch.startedAt).getTime();
  let nextMarked = false;
  return LAUNCH_MILESTONES.map((m) => {
    const done = launch.milestones.find((x) => x.key === m.key);
    const dueAt = start + m.minutes * 60_000;
    let state: MilestoneState;
    if (done) state = { kind: 'done', milestone: done };
    else if (launch.status !== 'watching') state = { kind: 'skipped' };
    else if (!nextMarked) {
      nextMarked = true;
      state = { kind: 'next', dueAt };
    } else state = { kind: 'pending', dueAt };
    return { key: m.key, label: m.label, question: m.question, state };
  });
}

/** "14 h restantes" / "35 min restantes" / "encerrando". */
export function remainingLabel(endsAt: string, nowMs: number): string {
  const min = Math.floor((new Date(endsAt).getTime() - nowMs) / 60_000);
  if (min <= 0) return 'encerrando';
  if (min < 60) return `${min} min restantes`;
  return `${Math.floor(min / 60)} h restantes`;
}

/** Selo do lançamento. */
export function launchBadge(l: Pick<SentinelLaunch, 'status' | 'verdict' | 'endsAt'>, nowMs: number): { text: string; tone: 'info' | 'good' | 'warning' | 'muted' } {
  if (l.status === 'watching') return { text: `Em observação · ${remainingLabel(l.endsAt, nowMs)}`, tone: 'info' };
  if (l.status === 'closed') return { text: 'Observação encerrada', tone: 'muted' };
  return l.verdict === 'attention' ? { text: 'Precisa de atenção', tone: 'warning' } : { text: 'Saudável', tone: 'good' };
}

/**
 * Interruptor: este projeto está sendo vigiado? Mesma regra do backend
 * (`sentinelEnabledFor`): a chave mestra manda, e projeto sem linha própria
 * entra ligado — um projeto novo não passa a ser ignorado em silêncio.
 */
export function projectWatched(settings: SentinelSettings, slug: string): boolean {
  if (settings.lockedOff || !settings.global.enabled) return false;
  return settings.projects.find((p) => p.slug === slug)?.enabled ?? true;
}

/** Texto sob a chave mestra: de onde vem o valor de agora. */
export function masterSwitchHint(settings: SentinelSettings): string | null {
  if (settings.global.fromEnv) return 'Ainda vale o padrão do servidor. A primeira mudança aqui passa a valer para todos os projetos.';
  return settings.global.updatedBy ? `Última mudança por ${settings.global.updatedBy}.` : null;
}

/** Silenciado agora? (o backend guarda até quando, não um liga/desliga.) */
export function isSilenced(a: Pick<SentinelAlert, 'silencedUntil'>, nowMs: number): boolean {
  return !!a.silencedUntil && new Date(a.silencedUntil).getTime() > nowMs;
}

export type AlertTone = 'critical' | 'warning' | 'resolved' | 'muted';

/**
 * Como o alerta aparece na Central: um estado só, na ordem em que importa —
 * resolvido, silenciado, reconhecido, e só então a gravidade.
 */
export function alertState(a: SentinelAlert, nowMs: number): { tone: AlertTone; label: string } {
  if (a.status === 'resolved') return { tone: 'resolved', label: 'Resolvido' };
  if (isSilenced(a, nowMs)) return { tone: 'muted', label: 'Silenciado' };
  if (a.acknowledgedAt) return { tone: a.severity === 'critical' ? 'critical' : 'warning', label: 'Visto' };
  return a.severity === 'critical' ? { tone: 'critical', label: 'Crítico' } : { tone: 'warning', label: 'Atenção' };
}

/** Peso de ordenação: o que exige ação primeiro, o que já foi tratado no fim. */
function alertRank(a: SentinelAlert, nowMs: number): number {
  if (a.status === 'resolved') return 4;
  if (isSilenced(a, nowMs)) return 3;
  if (a.acknowledgedAt) return 2;
  return a.severity === 'critical' ? 0 : 1;
}

/** Não mexe na lista recebida. Empate pelo mais recente. */
export function sortAlerts(list: readonly SentinelAlert[], nowMs: number): SentinelAlert[] {
  return [...list].sort((a, b) => alertRank(a, nowMs) - alertRank(b, nowMs) || b.lastSeenAt.localeCompare(a.lastSeenAt));
}

/**
 * Recorte do alerta em português. O backend manda `""` (projeto inteiro),
 * `gateway:woovi`, `utmify`, `meta`, `page:dominio/slug` ou `url:https://…`.
 */
export function scopeLabel(scope: string): string | null {
  if (!scope) return null;
  const [kind, ...rest] = scope.split(':');
  const value = rest.join(':');
  switch (kind) {
    case 'gateway':
      return `Gateway ${value}`;
    case 'page':
      return `Página ${value}`;
    case 'url':
      return value;
    case 'utmify':
      return 'Envio para a Utmify';
    case 'meta':
      return 'Envio para a Meta';
    default:
      return scope;
  }
}

/** Sinais em que "Ver doações" ajuda: o problema aparece na lista de registros. */
const RECORD_SIGNALS: ReadonlySet<string> = new Set([
  'checkouts_sem_pagamento',
  'pagamentos_parados',
  'gateway_parado',
  'envio_falhando',
  'valor_fora',
  'pico_checkouts',
  'identificacao_ruim',
]);

export function showsRecordsLink(a: Pick<SentinelAlert, 'signal' | 'slug'>): boolean {
  return a.slug !== '*' && RECORD_SIGNALS.has(a.signal);
}
