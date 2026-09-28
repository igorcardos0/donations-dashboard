import type {
  LaunchMilestone,
  LaunchMilestoneKey,
  SentinelAlert,
  SentinelChannel,
  SentinelClosedReason,
  SentinelLaunch,
  SentinelProjectPatch,
  SentinelProjectWatch,
  SentinelQuietHours,
  SentinelSettings,
  SentinelSignal,
  SentinelWatch,
  SentinelWatchKey,
} from '@core/models';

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
  if (a.status === 'resolved' && a.closedReason) return { tone: 'muted', label: 'Encerrado' };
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

/** Por que um alerta foi encerrado sem ter normalizado (vai depois de "Encerrado"). */
const CLOSED_REASONS: Record<SentinelClosedReason, string> = {
  signal_off: 'tipo de alerta desligado',
  project_off: 'projeto tirado da vigilância',
  no_campaign: 'sem campanha no ar',
  launch_closed: 'observação encerrada',
};

export function closedReasonLabel(reason: string | null | undefined): string | null {
  return reason ? (CLOSED_REASONS[reason as SentinelClosedReason] ?? reason) : null;
}

// ─────────────────────────────────────────────────────────── O que vigiar

export const CHANNEL_LABELS: Record<SentinelChannel, string> = { off: 'Desligado', panel: 'Painel', telegram: 'Telegram' };
export const CHANNEL_ORDER: readonly SentinelChannel[] = ['off', 'panel', 'telegram'];

export type WatchGroup = 'pagamentos' | 'paginas' | 'envios';
export const WATCH_GROUPS: { key: WatchGroup; label: string }[] = [
  { key: 'pagamentos', label: 'Pagamentos' },
  { key: 'paginas', label: 'Páginas e lançamentos' },
  { key: 'envios', label: 'Envios e tráfego' },
];

/** Nome, explicação e grupo de cada item do "O que vigiar". */
export const WATCH_ITEMS: Record<SentinelWatchKey, { label: string; help: string; group: WatchGroup }> = {
  pagamentos_parados: { label: SIGNAL_LABELS.pagamentos_parados, help: 'Nenhum pagamento há muito tempo, com checkouts chegando.', group: 'pagamentos' },
  gateway_parado: { label: SIGNAL_LABELS.gateway_parado, help: 'Um meio de pagamento parou e os outros não assumiram o volume dele.', group: 'pagamentos' },
  checkouts_sem_pagamento: { label: 'Conversão caiu', help: 'Checkouts chegando, mas bem menos pagos que o normal do horário.', group: 'pagamentos' },
  webhook_erro: { label: SIGNAL_LABELS.webhook_erro, help: 'Webhooks do gateway com erro ou sem checkout correspondente.', group: 'pagamentos' },
  recorrencia_recusas: { label: SIGNAL_LABELS.recorrencia_recusas, help: 'Muitas cobranças recorrentes recusadas no dia.', group: 'pagamentos' },
  valor_fora: { label: SIGNAL_LABELS.valor_fora, help: 'Valor das doações longe do normal (ex.: valor padrão da página errado).', group: 'pagamentos' },
  identificacao_ruim: { label: SIGNAL_LABELS.identificacao_ruim, help: 'Muitos pagos que só casaram com o checkout pelo nome.', group: 'pagamentos' },
  pagina_fora: { label: SIGNAL_LABELS.pagina_fora, help: 'A página não abre. Vale para lançamentos em observação.', group: 'paginas' },
  pagina_atrito: { label: SIGNAL_LABELS.pagina_atrito, help: 'Erros de JavaScript ou cliques de raiva acima do normal (uma vez por dia).', group: 'paginas' },
  lancamento: {
    label: 'Lançamentos',
    help: 'Página nova entra sozinha em 24 h de observação. Desligado: só pelo botão "Monitorar lançamento". Telegram: os pareceres também vão para o grupo.',
    group: 'paginas',
  },
  envio_falhando: { label: SIGNAL_LABELS.envio_falhando, help: 'Pagos que não foram enviados para a Utmify ou para a Meta.', group: 'envios' },
  pico_checkouts: { label: SIGNAL_LABELS.pico_checkouts, help: 'Muitos checkouts de um mesmo IP em pouco tempo (robô ou ataque).', group: 'envios' },
};

/** Itens do catálogo do servidor, por grupo, na ordem da tela. Item desconhecido (servidor mais novo) fica de fora. */
export function watchGroups(catalog: SentinelWatch['catalog']): { key: WatchGroup; label: string; items: { key: SentinelWatchKey; label: string; help: string; recommended: SentinelChannel }[] }[] {
  return WATCH_GROUPS.map((g) => ({
    ...g,
    items: catalog.filter((c) => WATCH_ITEMS[c.key]?.group === g.key).map((c) => ({ key: c.key, recommended: c.recommended, label: WATCH_ITEMS[c.key].label, help: WATCH_ITEMS[c.key].help })),
  })).filter((g) => g.items.length);
}

export function recommendedChannels(catalog: SentinelWatch['catalog']): Record<SentinelWatchKey, SentinelChannel> {
  return Object.fromEntries(catalog.map((c) => [c.key, c.recommended])) as Record<SentinelWatchKey, SentinelChannel>;
}

/** O que a pessoa está editando num projeto. */
export interface WatchDraft {
  enabled: boolean;
  onlyActiveCampaign: boolean;
  channels: Record<SentinelWatchKey, SentinelChannel>;
}

export function watchDraft(p: SentinelProjectWatch): WatchDraft {
  return { enabled: p.enabled, onlyActiveCampaign: p.onlyActiveCampaign, channels: { ...p.channels } };
}

export function sameChannels(a: Record<string, SentinelChannel>, b: Record<string, SentinelChannel>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => a[k] === b[k]);
}

/**
 * O que mandar ao salvar: só o que mudou. Tudo igual ao recomendado vai como
 * `channels: null` (volta ao padrão, e o projeto passa a seguir o recomendado
 * se ele mudar no servidor). null = nada para salvar.
 */
export function watchPatch(saved: WatchDraft, draft: WatchDraft, recommended: Record<SentinelWatchKey, SentinelChannel>): SentinelProjectPatch | null {
  const patch: SentinelProjectPatch = {};
  if (saved.enabled !== draft.enabled) patch.enabled = draft.enabled;
  if (saved.onlyActiveCampaign !== draft.onlyActiveCampaign) patch.onlyActiveCampaign = draft.onlyActiveCampaign;
  if (!sameChannels(saved.channels, draft.channels)) {
    if (sameChannels(draft.channels, recommended)) patch.channels = null;
    else {
      const changed = (Object.keys(draft.channels) as SentinelWatchKey[]).filter((k) => draft.channels[k] !== saved.channels[k]);
      patch.channels = Object.fromEntries(changed.map((k) => [k, draft.channels[k]]));
    }
  }
  return Object.keys(patch).length ? patch : null;
}

/** Itens que a mudança desliga (os alertas abertos deles são encerrados ao salvar). */
export function newlyOff(saved: WatchDraft, draft: WatchDraft): SentinelWatchKey[] {
  return (Object.keys(draft.channels) as SentinelWatchKey[]).filter((k) => draft.channels[k] === 'off' && saved.channels[k] !== 'off');
}

/** "4 no Telegram · 6 só no painel · 2 desligados". */
export function channelSummary(channels: Record<string, SentinelChannel>): string {
  const n = { telegram: 0, panel: 0, off: 0 };
  for (const c of Object.values(channels)) n[c]++;
  const parts = [`${n.telegram} no Telegram`, `${n.panel} só no painel`];
  if (n.off) parts.push(`${n.off} ${n.off === 1 ? 'desligado' : 'desligados'}`);
  return parts.join(' · ');
}

/** Situação do projeto na vigilância, na ordem em que manda: chave mestra, projeto, campanha. */
export function projectWatchState(
  p: Pick<SentinelProjectWatch, 'enabled' | 'onlyActiveCampaign' | 'campaign'>,
  masterOn: boolean,
): { label: string; tone: 'good' | 'muted' | 'warning' } {
  if (!masterOn) return { label: 'Sentinela desligada', tone: 'muted' };
  if (!p.enabled) return { label: 'Fora da vigilância', tone: 'muted' };
  if (p.onlyActiveCampaign && p.campaign && !p.campaign.active) return { label: 'Pausado: sem campanha no ar', tone: 'warning' };
  return { label: 'Vigiando', tone: 'good' };
}

/** Linha da campanha: o que foi medido e o que isso significa para a vigilância. */
export function campaignLine(campaign: SentinelProjectWatch['campaign'], rule: SentinelWatch['campaignRule']): string {
  if (!campaign) return 'Não deu para medir a campanha agora.';
  const n = campaign.checkouts;
  const counted = `${n} ${n === 1 ? 'checkout' : 'checkouts'} de campanha nas últimas ${rule.hours} h`;
  return campaign.active ? `Campanha no ar: ${counted}.` : `Sem campanha no ar: ${counted} (mínimo ${rule.minCheckouts}).`;
}

/** Opções do horário silencioso ("HH:MM-HH:MM"; "" = sem horário). */
export const QUIET_PRESETS: { value: string; label: string }[] = [
  { value: '', label: 'Sem horário silencioso' },
  { value: '22:00-07:00', label: 'Das 22h às 7h' },
  { value: '23:00-07:00', label: 'Das 23h às 7h' },
  { value: '00:00-07:00', label: 'Da meia-noite às 7h' },
  { value: '00:00-06:00', label: 'Da meia-noite às 6h' },
];

export function quietValue(q: SentinelQuietHours | null): string {
  return q ? `${q.from}-${q.to}` : '';
}

export function parseQuietValue(value: string): SentinelQuietHours | null {
  const m = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(value);
  return m ? { from: m[1], to: m[2] } : null;
}

/** "Das 23h às 7h" / "Das 23h30 às 7h". */
export function quietLabel(q: SentinelQuietHours | null): string {
  if (!q) return 'Sem horário silencioso';
  const h = (v: string) => (v === '00:00' ? 'meia-noite' : `${Number(v.slice(0, 2))}h${v.endsWith(':00') ? '' : v.slice(3)}`);
  return `${q.from === '00:00' ? 'Da' : 'Das'} ${h(q.from)} às ${h(q.to)}`;
}

/** Opções do seletor: os padrões e, se o gravado não for um deles, ele também. */
export function quietOptions(current: SentinelQuietHours | null): { value: string; label: string }[] {
  const v = quietValue(current);
  return QUIET_PRESETS.some((p) => p.value === v) ? QUIET_PRESETS : [...QUIET_PRESETS, { value: v, label: quietLabel(current) }];
}
