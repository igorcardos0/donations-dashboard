import type { SentinelAlert, SentinelChannel, SentinelSettings, SentinelWatch, SentinelWatchKey } from '@core/models';
import {
  alertState,
  campaignLine,
  channelSummary,
  closedReasonLabel,
  newlyOff,
  parseQuietValue,
  projectWatchState,
  quietLabel,
  quietOptions,
  quietValue,
  recommendedChannels,
  watchGroups,
  watchPatch,
  isSilenced, launchBadge, masterSwitchHint, milestoneStates, projectWatched, remainingLabel, scopeLabel, showsRecordsLink, signalLabel, sortAlerts } from './sentinel';

const start = '2026-09-25T12:00:00.000Z';
const t = (min: number) => new Date(start).getTime() + min * 60_000;

describe('Sentinela no painel', () => {
  it('rótulos dos sinais em pt-BR (desconhecido passa como veio)', () => {
    expect(signalLabel('gateway_parado')).toBe('Meio de pagamento parado');
    expect(signalLabel('novo_sinal')).toBe('novo_sinal');
  });

  it('tempo restante', () => {
    const endsAt = new Date(t(1440)).toISOString();
    expect(remainingLabel(endsAt, t(600))).toBe('14 h restantes');
    expect(remainingLabel(endsAt, t(1400))).toBe('40 min restantes');
    expect(remainingLabel(endsAt, t(1441))).toBe('encerrando');
  });

  it('estado dos marcos: feitos, o próximo, pendentes e pulados', () => {
    const m15 = { key: '15m' as const, at: start, verdict: 'ok' as const, summary: 'ok', lines: [], numbers: {} };
    const watching = milestoneStates({ startedAt: start, status: 'watching', milestones: [m15] });
    expect(watching.map((m) => m.state.kind)).toEqual(['done', 'next', 'pending', 'pending']);
    expect(watching[1].state).toEqual({ kind: 'next', dueAt: t(60) });
    const closed = milestoneStates({ startedAt: start, status: 'closed', milestones: [m15] });
    expect(closed.map((m) => m.state.kind)).toEqual(['done', 'skipped', 'skipped', 'skipped']);
  });

  it('selo do lançamento', () => {
    const endsAt = new Date(t(1440)).toISOString();
    expect(launchBadge({ status: 'watching', verdict: null, endsAt }, t(60)).text).toBe('Em observação · 23 h restantes');
    expect(launchBadge({ status: 'done', verdict: 'ok', endsAt }, t(2000))).toEqual({ text: 'Saudável', tone: 'good' });
    expect(launchBadge({ status: 'done', verdict: 'attention', endsAt }, t(2000)).tone).toBe('warning');
    expect(launchBadge({ status: 'closed', verdict: null, endsAt }, t(100)).tone).toBe('muted');
  });
});

describe('interruptor da Sentinela', () => {
  const s = (over: Partial<SentinelSettings> = {}): SentinelSettings => ({
    lockedOff: false,
    global: { enabled: true, fromEnv: false, updatedBy: 'admin@demo.local', updatedAt: '2026-09-26T12:00:00.000Z' },
    projects: [],
    ...over,
  });

  it('projeto sem linha própria entra vigiado', () => {
    expect(projectWatched(s(), 'projeto-novo')).toBe(true);
  });

  it('projeto marcado como desligado não é vigiado, e os outros continuam', () => {
    const settings = s({ projects: [{ slug: 'patas-do-sol', enabled: false, updatedBy: null, updatedAt: null }] });
    expect(projectWatched(settings, 'patas-do-sol')).toBe(false);
    expect(projectWatched(settings, 'cdm-mili')).toBe(true);
  });

  it('chave mestra desligada desliga todos, mesmo os marcados como ligados', () => {
    const settings = s({
      global: { enabled: false, fromEnv: false, updatedBy: null, updatedAt: null },
      projects: [{ slug: 'patas-do-sol', enabled: true, updatedBy: null, updatedAt: null }],
    });
    expect(projectWatched(settings, 'patas-do-sol')).toBe(false);
  });

  it('trancada no servidor vence o painel', () => {
    expect(projectWatched(s({ lockedOff: true }), 'patas-do-sol')).toBe(false);
  });

  it('sem linha no banco, a dica diz que vale o padrão do servidor', () => {
    const hint = masterSwitchHint(s({ global: { enabled: false, fromEnv: true, updatedBy: null, updatedAt: null } }));
    expect(hint).toContain('padrão do servidor');
  });

  it('com linha no banco, a dica diz quem mudou', () => {
    expect(masterSwitchHint(s())).toBe('Última mudança por admin@demo.local.');
  });

  it('sem quem mudou, não inventa dica', () => {
    expect(masterSwitchHint(s({ global: { enabled: true, fromEnv: false, updatedBy: null, updatedAt: null } }))).toBeNull();
  });
});

describe('Central de alertas', () => {
  const NOW = new Date('2026-09-26T15:00:00.000Z').getTime();
  const a = (over: Partial<SentinelAlert> = {}): SentinelAlert => ({
    id: 1,
    slug: 'patas-do-sol',
    signal: 'pagamentos_parados',
    scope: '',
    severity: 'critical',
    status: 'open',
    title: 'Nenhum pagamento há 40 min',
    details: [],
    numbers: {},
    launchId: null,
    firstSeenAt: '2026-09-26T14:00:00.000Z',
    openedAt: '2026-09-26T14:05:00.000Z',
    lastSeenAt: '2026-09-26T14:55:00.000Z',
    resolvedAt: null,
    acknowledgedAt: null,
    acknowledgedBy: null,
    silencedUntil: null,
    ...over,
  });

  it('silenciado só conta enquanto o prazo não passou', () => {
    expect(isSilenced(a({ silencedUntil: '2026-09-26T16:00:00.000Z' }), NOW)).toBe(true);
    expect(isSilenced(a({ silencedUntil: '2026-09-26T14:00:00.000Z' }), NOW)).toBe(false);
    expect(isSilenced(a(), NOW)).toBe(false);
  });

  it('resolvido vence silenciado, que vence reconhecido, que vence a gravidade', () => {
    expect(alertState(a({ status: 'resolved', silencedUntil: '2026-09-26T16:00:00.000Z', acknowledgedAt: NOW.toString() }), NOW).label).toBe('Resolvido');
    expect(alertState(a({ silencedUntil: '2026-09-26T16:00:00.000Z', acknowledgedAt: '2026-09-26T14:30:00.000Z' }), NOW).label).toBe('Silenciado');
    expect(alertState(a({ acknowledgedAt: '2026-09-26T14:30:00.000Z' }), NOW).label).toBe('Visto');
    expect(alertState(a(), NOW)).toEqual({ tone: 'critical', label: 'Crítico' });
    expect(alertState(a({ severity: 'warning' }), NOW)).toEqual({ tone: 'warning', label: 'Atenção' });
  });

  it('encerrado sem normalizar não se passa por resolvido', () => {
    expect(alertState(a({ status: 'resolved', closedReason: 'no_campaign' }), NOW)).toEqual({ tone: 'muted', label: 'Encerrado' });
    expect(closedReasonLabel('signal_off')).toBe('tipo de alerta desligado');
    expect(closedReasonLabel(null)).toBeNull();
    expect(closedReasonLabel('motivo_novo')).toBe('motivo_novo');
  });

  it('reconhecido mantém o tom da gravidade (ainda é um problema aberto)', () => {
    expect(alertState(a({ acknowledgedAt: '2026-09-26T14:30:00.000Z' }), NOW).tone).toBe('critical');
    expect(alertState(a({ severity: 'warning', acknowledgedAt: '2026-09-26T14:30:00.000Z' }), NOW).tone).toBe('warning');
  });

  it('ordena por urgência: crítico, atenção, visto, silenciado, resolvido', () => {
    const list = [
      a({ id: 5, status: 'resolved' }),
      a({ id: 4, silencedUntil: '2026-09-26T16:00:00.000Z' }),
      a({ id: 3, acknowledgedAt: '2026-09-26T14:30:00.000Z' }),
      a({ id: 2, severity: 'warning' }),
      a({ id: 1 }),
    ];
    expect(sortAlerts(list, NOW).map((x) => x.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('empate na urgência vai pelo mais recente, e a lista recebida não é tocada', () => {
    const list = [a({ id: 1, lastSeenAt: '2026-09-26T10:00:00.000Z' }), a({ id: 2, lastSeenAt: '2026-09-26T14:00:00.000Z' })];
    expect(sortAlerts(list, NOW).map((x) => x.id)).toEqual([2, 1]);
    expect(list.map((x) => x.id)).toEqual([1, 2]);
  });

  it('traduz o recorte do backend', () => {
    expect(scopeLabel('')).toBeNull();
    expect(scopeLabel('gateway:woovi')).toBe('Gateway woovi');
    expect(scopeLabel('page:doe.site.org/natal')).toBe('Página doe.site.org/natal');
    expect(scopeLabel('url:https://doe.site.org/natal')).toBe('https://doe.site.org/natal');
    expect(scopeLabel('utmify')).toBe('Envio para a Utmify');
    expect(scopeLabel('meta')).toBe('Envio para a Meta');
    expect(scopeLabel('coisa-nova')).toBe('coisa-nova');
  });

  it('"Ver doações" só onde o problema aparece nos registros, e nunca no alerta da API', () => {
    expect(showsRecordsLink(a({ signal: 'pagamentos_parados' }))).toBe(true);
    expect(showsRecordsLink(a({ signal: 'pagina_fora' }))).toBe(false);
    expect(showsRecordsLink(a({ signal: 'api_erros', slug: '*' }))).toBe(false);
  });
});

describe('O que vigiar', () => {
  const catalog: SentinelWatch['catalog'] = [
    { key: 'pagamentos_parados', recommended: 'telegram' },
    { key: 'pagina_fora', recommended: 'telegram' },
    { key: 'valor_fora', recommended: 'panel' },
    { key: 'lancamento', recommended: 'panel' },
  ];
  const recommended = recommendedChannels(catalog);
  const draft = (channels: Partial<Record<SentinelWatchKey, SentinelChannel>> = {}, over = {}) => ({
    enabled: true,
    onlyActiveCampaign: true,
    channels: { ...recommended, ...channels },
    ...over,
  });

  it('agrupa na ordem da tela e ignora item que o painel não conhece', () => {
    const groups = watchGroups([...catalog, { key: 'sinal_novo' as SentinelWatchKey, recommended: 'panel' }]);
    expect(groups.map((g) => g.label)).toEqual(['Pagamentos', 'Páginas e lançamentos']);
    expect(groups[0].items.map((i) => i.key)).toEqual(['pagamentos_parados', 'valor_fora']);
    expect(groups[1].items.map((i) => i.label)).toEqual(['Página fora do ar', 'Lançamentos']);
  });

  it('salvar manda só o que mudou; nada mudou = nada a salvar', () => {
    expect(watchPatch(draft(), draft(), recommended)).toBeNull();
    expect(watchPatch(draft(), draft({}, { onlyActiveCampaign: false }), recommended)).toEqual({ onlyActiveCampaign: false });
    expect(watchPatch(draft(), draft({ valor_fora: 'off' }), recommended)).toEqual({ channels: { valor_fora: 'off' } });
    expect(watchPatch(draft({ valor_fora: 'off' }), draft({ valor_fora: 'off', pagina_fora: 'panel' }, { enabled: false }), recommended)).toEqual({
      enabled: false,
      channels: { pagina_fora: 'panel' },
    });
  });

  it('voltar tudo ao recomendado vai como channels: null', () => {
    expect(watchPatch(draft({ valor_fora: 'off', pagina_fora: 'panel' }), draft(), recommended)).toEqual({ channels: null });
  });

  it('o que a mudança desliga (pede confirmação e encerra os abertos)', () => {
    expect(newlyOff(draft({ valor_fora: 'off' }), draft({ valor_fora: 'off', pagina_fora: 'off', lancamento: 'telegram' }))).toEqual(['pagina_fora']);
  });

  it('resumo dos canais', () => {
    expect(channelSummary(recommended)).toBe('2 no Telegram · 2 só no painel');
    expect(channelSummary({ ...recommended, valor_fora: 'off' })).toBe('2 no Telegram · 1 só no painel · 1 desligado');
  });

  it('situação do projeto: chave mestra, projeto, campanha', () => {
    const on = { enabled: true, onlyActiveCampaign: true, campaign: { active: true, checkouts: 40, checkedAt: '' } };
    expect(projectWatchState(on, true)).toEqual({ label: 'Vigiando', tone: 'good' });
    expect(projectWatchState(on, false).label).toBe('Sentinela desligada');
    expect(projectWatchState({ ...on, enabled: false }, true).label).toBe('Fora da vigilância');
    const idle = { ...on, campaign: { active: false, checkouts: 1, checkedAt: '' } };
    expect(projectWatchState(idle, true)).toEqual({ label: 'Pausado: sem campanha no ar', tone: 'warning' });
    expect(projectWatchState({ ...idle, onlyActiveCampaign: false }, true).label).toBe('Vigiando');
  });

  it('linha da campanha', () => {
    const rule = { hours: 3, minCheckouts: 3 };
    expect(campaignLine({ active: true, checkouts: 48, checkedAt: '' }, rule)).toBe('Campanha no ar: 48 checkouts de campanha nas últimas 3 h.');
    expect(campaignLine({ active: false, checkouts: 1, checkedAt: '' }, rule)).toBe('Sem campanha no ar: 1 checkout de campanha nas últimas 3 h (mínimo 3).');
    expect(campaignLine(null, rule)).toBe('Não deu para medir a campanha agora.');
  });

  it('horário silencioso: valor, rótulo e opção gravada fora dos padrões', () => {
    expect(quietValue(null)).toBe('');
    expect(parseQuietValue('23:00-07:00')).toEqual({ from: '23:00', to: '07:00' });
    expect(parseQuietValue('')).toBeNull();
    expect(quietLabel({ from: '00:00', to: '07:00' })).toBe('Da meia-noite às 7h');
    expect(quietLabel({ from: '23:30', to: '06:00' })).toBe('Das 23h30 às 6h');
    expect(quietOptions({ from: '23:00', to: '07:00' }).some((o) => o.value === '23:00-07:00')).toBe(true);
    expect(quietOptions({ from: '21:00', to: '08:00' }).at(-1)).toEqual({ value: '21:00-08:00', label: 'Das 21h às 8h' });
  });
});
