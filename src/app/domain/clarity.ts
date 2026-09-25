import type { ClarityGroupRow, ClarityKpis } from '@core/models';

/**
 * Leitura dos dados do Microsoft Clarity no painel. O cálculo (taxas, médias)
 * é do backend (clarity.metrics.ts); aqui só o que decide o que mostrar.
 */

/**
 * Mapas de calor do projeto no Clarity. A API de exportação NÃO entrega mapa de
 * calor e não há parâmetro documentado para abrir a página exata — o painel abre
 * a tela de mapas e copia a URL para colar no filtro.
 */
export function clarityHeatmapsUrl(projectId: string): string {
  return `https://clarity.microsoft.com/projects/view/${encodeURIComponent(projectId)}/heatmaps`;
}

export function clarityRecordingsUrl(projectId: string): string {
  return `https://clarity.microsoft.com/projects/view/${encodeURIComponent(projectId)}/impressions`;
}

export function clarityDashboardUrl(projectId: string): string {
  return `https://clarity.microsoft.com/projects/view/${encodeURIComponent(projectId)}/dashboard`;
}

export type Friction = 'alta' | 'media' | 'baixa' | 'sem-dado';

/**
 * Nível de atrito de um evento (% das sessões). Referências de mercado do próprio
 * Clarity: cliques de raiva acima de ~5% das sessões e cliques mortos acima de
 * ~20% já pedem investigação; erros de JavaScript acima de ~5% também.
 */
export const FRICTION_LIMITS = {
  rage: { media: 2, alta: 5 },
  dead: { media: 10, alta: 20 },
  quickback: { media: 5, alta: 10 },
  errors: { media: 2, alta: 5 },
} as const;

export function friction(pct: number | null, kind: keyof typeof FRICTION_LIMITS): Friction {
  if (pct === null || !Number.isFinite(pct)) return 'sem-dado';
  const l = FRICTION_LIMITS[kind];
  return pct >= l.alta ? 'alta' : pct >= l.media ? 'media' : 'baixa';
}

/** Erros de JavaScript + cliques em erro, em % das sessões do recorte (sem somar a mesma sessão duas vezes além do teto). */
export function errorPct(row: Pick<ClarityGroupRow, 'sessions' | 'scriptError' | 'errorClick'>): number | null {
  const a = row.scriptError.sessions;
  const b = row.errorClick.sessions;
  if (!row.sessions || (a === null && b === null)) return null;
  return Math.min(100, (((a ?? 0) + (b ?? 0)) / row.sessions) * 100);
}

/** "1 min 05 s" / "42 s". */
export function formatSeconds(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const s = Math.round(value);
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

/** Caminho legível da URL (sem domínio e sem query string). */
export function pagePath(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return url;
  }
}

/** "/doar/cartao" + "doe.site.org": caminho em destaque, domínio embaixo. */
export function splitPageUrl(url: string): { path: string; host: string } {
  try {
    const u = new URL(url);
    return { path: u.pathname || '/', host: u.host };
  } catch {
    return { path: url, host: '' };
  }
}

/** Recortes da coleta (dimensões do SYNC_PLANS do backend) em pt-BR. */
export function dimensionLabel(key: string): string {
  const map: Record<string, string> = { URL: 'páginas', Device: 'dispositivos', 'Source|Medium|Campaign': 'origens do tráfego' };
  return map[key] ?? key;
}

/** Legenda dos níveis de atrito (os mesmos limites de `friction`). */
export function frictionLegend(): string {
  const l = FRICTION_LIMITS;
  return `Alto a partir de: raiva ${l.rage.alta}%, cliques mortos ${l.dead.alta}%, voltas rápidas ${l.quickback.alta}%, erros ${l.errors.alta}%. Atenção a partir de ${l.rage.media}%, ${l.dead.media}%, ${l.quickback.media}% e ${l.errors.media}%.`;
}

/** Rótulos dos dispositivos que o Clarity manda (em inglês). */
export function deviceLabel(value: string): string {
  const map: Record<string, string> = { mobile: 'Celular', pc: 'Computador', desktop: 'Computador', tablet: 'Tablet', other: 'Outro' };
  return map[value.toLowerCase()] ?? value;
}

const r1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const r0 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v));

function rates(row: Pick<ClarityGroupRow, 'dead' | 'rage' | 'quickback' | 'scriptError' | 'errorClick'>) {
  return {
    raiva: r1(row.rage.sessionsPct),
    mortos: r1(row.dead.sessionsPct),
    voltasRapidas: r1(row.quickback.sessionsPct),
    errosJs: r1(row.scriptError.sessionsPct),
    cliqueEmErro: r1(row.errorClick.sessionsPct),
  };
}

function digestRow(row: ClarityGroupRow) {
  return {
    ...row.labels,
    sessoes: r0(row.sessions),
    pctSessoesCom: rates(row),
    rolagemMediaPct: r1(row.scrollDepth),
    tempoAtivoMedioSeg: r0(row.engagementTime),
  };
}

function digestTotals(k: ClarityKpis) {
  return {
    sessoes: r0(k.sessions),
    usuarios: r0(k.users),
    sessoesDeBot: r0(k.botSessions),
    paginasPorSessao: r1(k.pagesPerSession),
    rolagemMediaPct: r1(k.scrollDepth),
    tempoAtivoMedioSeg: r0(k.engagementTime),
    pctSessoesCom: { ...rates(k), rolagemExcessiva: r1(k.excessiveScroll.sessionsPct) },
  };
}

export interface ClarityDigestInput {
  slug: string;
  snapshotDate: string;
  kpis: ClarityKpis | null;
  devices: ClarityGroupRow[];
  sources: ClarityGroupRow[];
  pages: ClarityGroupRow[];
  truncated: string[];
  previous?: { snapshotDate: string; kpis: ClarityKpis | null } | null;
}

/**
 * Resumo de uma coleta pronto para colar numa IA: números arredondados, nomes
 * explícitos, as regras de atrito do painel e nenhum dado pessoal (o Clarity
 * não manda; as URLs já vêm sem query string do backend).
 */
export function clarityDigest(input: ClarityDigestInput) {
  return {
    fonte: 'Microsoft Clarity (Data Export API), coletado pelo Painel SOS',
    projeto: input.slug,
    coleta: input.snapshotDate,
    janela: 'últimas 24 h até o momento da coleta',
    totais: input.kpis ? digestTotals(input.kpis) : null,
    coletaAnterior: input.previous?.kpis ? { coleta: input.previous.snapshotDate, totais: digestTotals(input.previous.kpis) } : null,
    dispositivos: input.devices.map(digestRow),
    origens: input.sources.slice(0, 20).map(digestRow),
    paginas: input.pages.map(digestRow),
    referenciasDeAtrito: {
      descricao: '% das sessões com o evento a partir do qual o painel marca atenção (media) ou alto (alta)',
      limites: FRICTION_LIMITS,
    },
    observacoes: [
      'Mapas de calor não saem pela API do Clarity: veja no site do Clarity ou anexe o PNG/CSV baixado de lá.',
      ...(input.truncated.length ? [`Recortes cortados em 1.000 linhas pelo Clarity: ${input.truncated.join(', ')}.`] : []),
    ],
  };
}
