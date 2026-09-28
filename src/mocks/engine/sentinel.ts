import type {
  LaunchMilestone,
  LaunchMilestoneKey,
  SentinelAlert,
  SentinelChannel,
  SentinelCheck,
  SentinelLaunch,
  SentinelQuietHours,
  SentinelWatchKey,
} from '@core/models';
import { LAUNCH_MILESTONES } from '@domain/sentinel';
import { rngFor } from '../util';

/** Estado da Sentinela no mock (espelha sentinel_alerts / sentinel_launches). */
export interface MockSentinel {
  seq: number;
  alerts: SentinelAlert[];
  launches: SentinelLaunch[];
  /**
   * Interruptor (sentinel_settings do backend). `global: null` = sem linha, vale
   * o padrão do servidor; aqui o padrão do mock é ligada, para a tela ter dados.
   */
  settings: {
    global: boolean | null;
    projects: Record<string, boolean>;
    /** "O que vigiar" gravado por projeto (coluna `config` do backend). Sem chave = recomendado. */
    watch: Record<string, { onlyActiveCampaign?: boolean; channels?: Partial<Record<SentinelWatchKey, SentinelChannel>> }>;
    /** Linha `*`: horário silencioso e canal dos erros da API. */
    globalWatch: { quietHours?: SentinelQuietHours | null; apiErrors?: SentinelChannel };
    updatedBy: string | null;
    updatedAt: string | null;
  };
}

/** Igual a WATCH_DEFAULTS do backend (src/sentinel/watch.ts), na ordem da tela. */
export const MOCK_WATCH_DEFAULTS: Record<SentinelWatchKey, SentinelChannel> = {
  pagamentos_parados: 'telegram',
  gateway_parado: 'telegram',
  checkouts_sem_pagamento: 'telegram',
  webhook_erro: 'telegram',
  envio_falhando: 'telegram',
  pagina_fora: 'telegram',
  recorrencia_recusas: 'panel',
  valor_fora: 'panel',
  identificacao_ruim: 'panel',
  pico_checkouts: 'panel',
  pagina_atrito: 'panel',
  lancamento: 'panel',
};

/** Igual a RULES.campanha do backend. */
export const MOCK_CAMPAIGN_RULE = { hours: 3, minCheckouts: 3 };

/**
 * "Campanha no ar" simulada: fixa por projeto, para a tela e os testes serem
 * previsíveis. Lar dos Bigodes fica sem campanha (mostra o "pausado").
 */
export function mockCampaignCheckouts(slug: string): number {
  if (slug === 'lar-dos-bigodes') return 1;
  return 12 + Math.floor(rngFor(`campanha:${slug}`)() * 60);
}

const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

function milestone(key: LaunchMilestoneKey, at: number, attention: boolean, lines: string[]): LaunchMilestone {
  const label = LAUNCH_MILESTONES.find((m) => m.key === key)!.label;
  const summary =
    key === '24h'
      ? attention
        ? 'Lançamento precisa de atenção.'
        : 'Lançamento saudável nas primeiras 24 h.'
      : attention
        ? `Marco de ${label}: atenção.`
        : `Marco de ${label}: tudo normal.`;
  return { key, at: iso(at), verdict: attention ? 'attention' : 'ok', summary, lines, numbers: {} };
}

function alert(p: Partial<SentinelAlert> & Pick<SentinelAlert, 'id' | 'slug' | 'signal' | 'severity' | 'title'>, at: number): SentinelAlert {
  return {
    scope: '',
    status: 'open',
    details: [],
    numbers: {},
    launchId: null,
    firstSeenAt: iso(at - 10 * MIN),
    openedAt: iso(at - 5 * MIN),
    lastSeenAt: iso(at),
    resolvedAt: null,
    acknowledgedAt: null,
    acknowledgedBy: null,
    silencedUntil: null,
    closedReason: null,
    ...p,
  };
}

/** Um lançamento em observação, um saudável e um que precisou de atenção, mais alertas de exemplo. */
export function seedSentinel(nowMs: number): MockSentinel {
  const watchingStart = nowMs - 7 * 60 * MIN;
  const doneStart = nowMs - 3 * 24 * 60 * MIN;
  const badStart = nowMs - 5 * 24 * 60 * MIN;
  const ref = { checkouts: 1840, paid: 460, source: 'irmas' as const };
  const launches: SentinelLaunch[] = [
    {
      id: 1,
      slug: 'patas-do-sol',
      url: 'https://doe.paws.example.org/inverno',
      pageDomain: 'doe.paws.example.org',
      pageSlug: 'inverno',
      source: 'auto',
      status: 'watching',
      verdict: null,
      reference: ref,
      milestones: [
        milestone('15m', watchingStart + 15 * MIN, false, ['Página no ar (média 420 ms).', '9 checkouts, 2 pagos (22,2%).', 'Primeiro pagamento já chegou.']),
        milestone('1h', watchingStart + 60 * MIN, false, ['Página no ar (média 435 ms).', '41 checkouts, 11 pagos (26,8%).', 'Referência (primeiras 24 h das páginas irmãs): 25%.', 'Envios para Utmify saindo.', 'Envios para Meta saindo.']),
        milestone('6h', watchingStart + 360 * MIN, true, ['Clarity: 6,2% das sessões com erro de JavaScript.', 'Página no ar (média 470 ms).', '212 checkouts, 49 pagos (23,1%).', 'Referência (primeiras 24 h das páginas irmãs): 25%.']),
      ],
      startedAt: iso(watchingStart),
      endsAt: iso(watchingStart + 24 * 60 * MIN),
      closedAt: null,
      createdBy: null,
      lastCheck: null,
    },
    {
      id: 2,
      slug: 'patas-do-sol',
      url: 'https://doar.paws.example.org/racao',
      pageDomain: 'doar.paws.example.org',
      pageSlug: 'racao',
      source: 'manual',
      status: 'done',
      verdict: 'ok',
      reference: ref,
      milestones: LAUNCH_MILESTONES.map((m) => milestone(m.key, doneStart + m.minutes * MIN, false, ['Página no ar.', 'Conversão dentro da referência.'])),
      startedAt: iso(doneStart),
      endsAt: iso(doneStart + 24 * 60 * MIN),
      closedAt: iso(doneStart + 24 * 60 * MIN),
      createdBy: 'admin@demo.local',
      lastCheck: null,
    },
    {
      id: 3,
      slug: 'lar-dos-bigodes',
      url: 'https://ajude.whiskers.example.org/gatil',
      pageDomain: 'ajude.whiskers.example.org',
      pageSlug: 'gatil',
      source: 'auto',
      status: 'done',
      verdict: 'attention',
      reference: { checkouts: 90, paid: 20, source: 'projeto' },
      milestones: LAUNCH_MILESTONES.map((m) =>
        milestone(m.key, badStart + m.minutes * MIN, m.key !== '15m', m.key === '15m' ? ['Página no ar.'] : ['Pixel da Meta não encontrado no HTML.', 'Conversão abaixo da referência (12% × 22%).']),
      ),
      startedAt: iso(badStart),
      endsAt: iso(badStart + 24 * 60 * MIN),
      closedAt: iso(badStart + 24 * 60 * MIN),
      createdBy: null,
      lastCheck: null,
    },
  ];
  const alerts = [
    alert(
      {
        id: 1,
        slug: 'patas-do-sol',
        signal: 'pagina_atrito',
        scope: 'scriptError',
        severity: 'warning',
        title: '6,2% das sessões com erros de JavaScript (média 1,4%)',
        details: ['Veja as páginas com mais atrito em Análise → Comportamento na página.'],
        launchId: 1,
      },
      nowMs,
    ),
    alert(
      {
        id: 2,
        slug: 'patas-do-sol',
        signal: 'envio_falhando',
        scope: 'utmify',
        severity: 'warning',
        title: '14 de 38 pagos sem envio para Utmify (24 h)',
        details: ['Normal do projeto: 3% sem envio. Agora: 36,8%.'],
      },
      nowMs,
    ),
    // Crítico aberto e sem lançamento: é o que faz o sino contar, a faixa vermelha
    // aparecer e o farol do projeto ficar vermelho na Central e nos Projetos.
    alert(
      {
        id: 4,
        slug: 'patas-do-sol',
        signal: 'pagamentos_parados',
        severity: 'critical',
        title: 'Nenhum pagamento há 42 min',
        details: ['Normal para este dia e horário: 6 a 10 pagos.', 'Checkouts continuam chegando (23).'],
      },
      nowMs - 42 * MIN,
    ),
    // Encerrado sem normalizar: o projeto ficou sem campanha no ar.
    alert(
      {
        id: 5,
        slug: 'lar-dos-bigodes',
        signal: 'valor_fora',
        severity: 'warning',
        status: 'resolved',
        title: 'Ticket médio da última hora em R$ 12,00 (normal R$ 45,00)',
        details: ['11 pagos na última hora.'],
        resolvedAt: iso(nowMs - 3 * 60 * MIN),
        closedReason: 'no_campaign',
      },
      nowMs - 4 * 60 * MIN,
    ),
    alert(
      {
        id: 3,
        slug: 'lar-dos-bigodes',
        signal: 'pagina_fora',
        scope: 'url:https://ajude.whiskers.example.org/gatil',
        severity: 'critical',
        status: 'resolved',
        title: 'Página com problema: https://ajude.whiskers.example.org/gatil',
        details: ['HTTP 502'],
        launchId: 3,
        resolvedAt: iso(badStart + 3 * 60 * MIN),
      },
      badStart + 3 * 60 * MIN,
    ),
  ];
  return { seq: 10, alerts, launches, settings: { global: true, projects: {}, watch: {}, globalWatch: {}, updatedBy: null, updatedAt: null } };
}

/** Checagens sintéticas (a cada 2 min) do lançamento, determinísticas. */
export function mockChecks(l: SentinelLaunch, nowMs: number, limit = 30): SentinelCheck[] {
  const end = l.status === 'watching' ? nowMs : new Date(l.closedAt ?? l.endsAt).getTime();
  const start = new Date(l.startedAt).getTime();
  const out: SentinelCheck[] = [];
  for (let t = end - ((end - start) % (2 * MIN)); t >= start && out.length < limit; t -= 2 * MIN) {
    const rng = rngFor(`check:${l.id}:${t}`);
    const down = l.id === 3 && t < start + 3 * 60 * MIN && t > start + 2 * 60 * MIN;
    out.push({
      ok: !down,
      status: down ? 502 : 200,
      ms: down ? 90 : Math.round(300 + rng() * 350),
      problems: down ? ['HTTP 502'] : l.id === 3 ? ['Pixel da Meta não encontrado no HTML'] : [],
      checkedAt: iso(t),
    });
  }
  return out;
}

/** Marcos que venceram desde a última leitura (o mock não tem agendador): tudo "normal". */
export function advanceMockLaunch(l: SentinelLaunch, nowMs: number): void {
  if (l.status !== 'watching') return;
  const start = new Date(l.startedAt).getTime();
  for (const m of LAUNCH_MILESTONES) {
    if (nowMs >= start + m.minutes * MIN && !l.milestones.some((x) => x.key === m.key)) {
      l.milestones.push(milestone(m.key, start + m.minutes * MIN, false, ['Página no ar.', 'Sem problemas nas regras do marco.']));
    }
  }
  if (nowMs >= new Date(l.endsAt).getTime()) {
    l.status = 'done';
    l.closedAt = l.endsAt;
    l.verdict = l.milestones.some((m) => m.verdict === 'attention') ? 'attention' : 'ok';
  }
}
