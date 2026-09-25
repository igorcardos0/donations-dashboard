import type { ProjectModules, RecordsQueryParams } from '@core/models';
import { PERIOD_KEYS, type PeriodKey, effectiveWindow, periodLabel, periodRange } from './periods';
import { MATCH_SOURCE_OPTIONS, RECURRING_GATEWAYS, eventLabel, gatewayLabel } from './record-rules';
import { formatMoney } from './money';

/**
 * Estado dos filtros de Doações, com ida e volta na URL (filtros compartilháveis,
 * voltar/avançar do navegador) e montagem dos RecordsQueryParams do backend.
 */

/** Opção "(Sem X)" dos filtros multi-seleção → `*IncludeNull: true`. */
export const NONE = '__none__';

export type RecordsView =
  | 'todos'
  | 'pagos'
  | 'pendentes'
  | 'pix-direto'
  | 'recorrentes'
  | 'campanha'
  | 'campanha-recorrente'
  | 'automaticos';

export type MatchSource = 'lead_id' | 'first_name' | 'direct' | 'unknown';
export type DayTz = 'auto' | 'sp' | 'utmify';
export type Presence = 'com' | 'sem';

/** Filtros que uma visão pode travar (e que somem do sheet de filtros). */
export type LockableFilter = 'event' | 'gateways' | 'matchSource';

export type ViewDef = {
  key: RecordsView;
  label: string;
  hint: string;
  base: Partial<RecordsQueryParams>;
  locks: LockableFilter[];
};

const VIEW_DEFS: Record<RecordsView, ViewDef> = {
  todos: { key: 'todos', label: 'Todos', hint: 'Checkouts e doações', base: {}, locks: [] },
  pagos: { key: 'pagos', label: 'Pagos', hint: 'Só doações pagas', base: { event: 'paid' }, locks: ['event'] },
  pendentes: {
    key: 'pendentes',
    label: 'Pendentes',
    hint: 'Checkouts iniciados que ainda não pagaram',
    base: { event: 'initiate_checkout' },
    locks: ['event'],
  },
  'pix-direto': {
    key: 'pix-direto',
    label: 'Pix direto',
    hint: 'Pagamentos na chave Pix, sem checkout',
    base: { matchSource: 'direct' },
    locks: ['matchSource'],
  },
  recorrentes: {
    key: 'recorrentes',
    label: 'Recorrentes',
    hint: 'Pix Automático: assinaturas e parcelas',
    base: { gatewayIn: [...RECURRING_GATEWAYS] },
    locks: ['gateways'],
  },
  campanha: {
    key: 'campanha',
    label: 'Campanha',
    hint: 'Vindos de uma página de campanha (com page_url)',
    base: { hasPageUrl: true },
    locks: [],
  },
  'campanha-recorrente': {
    key: 'campanha-recorrente',
    label: 'Campanha recorrente',
    hint: 'Página de campanha + Pix Automático mensal',
    base: { hasPageUrl: true, gatewayIn: ['infopago_pix_recurring'] },
    locks: ['gateways'],
  },
  automaticos: {
    key: 'automaticos',
    label: 'Automáticos',
    hint: 'Sem página e sem redirecionamento',
    base: { hasRedirect: false, hasPageUrl: false },
    locks: [],
  },
};

const STANDARD_ORDER: RecordsView[] = ['todos', 'pagos', 'pendentes', 'pix-direto', 'recorrentes'];
const SPLIT_ORDER: RecordsView[] = ['campanha', 'campanha-recorrente', 'automaticos', 'todos', 'pagos'];

export function viewsFor(modules: ProjectModules): ViewDef[] {
  const order = modules.recordViews === 'campaign_split' ? SPLIT_ORDER : STANDARD_ORDER;
  return order.map((k) => VIEW_DEFS[k]);
}

export function defaultView(modules: ProjectModules): RecordsView {
  return modules.recordViews === 'campaign_split' ? 'campanha' : 'todos';
}

export function viewDef(view: RecordsView): ViewDef {
  return VIEW_DEFS[view];
}

export interface RecordsFilters {
  /** null = visão padrão do projeto */
  view: RecordsView | null;
  period: PeriodKey;
  from: string | null;
  to: string | null;
  /** Janela do dia: 'auto' usa o fuso da Utmify do projeto quando ≠ GMT-3. */
  dayTz: DayTz;
  search: string;
  event: string | null;
  campaigns: string[];
  causes: string[];
  gateways: string[];
  countries: string[];
  domains: string[];
  slugs: string[];
  pixKeys: string[];
  phone: Presence | null;
  fee: Presence | null;
  matchSource: MatchSource | null;
  valueMin: number | null;
  valueMax: number | null;
  paidFrom: string | null;
  paidTo: string | null;
  page: number;
}

export const DEFAULT_FILTERS: RecordsFilters = {
  view: null,
  period: 'today',
  from: null,
  to: null,
  dayTz: 'auto',
  search: '',
  event: null,
  campaigns: [],
  causes: [],
  gateways: [],
  countries: [],
  domains: [],
  slugs: [],
  pixKeys: [],
  phone: null,
  fee: null,
  matchSource: null,
  valueMin: null,
  valueMax: null,
  paidFrom: null,
  paidTo: null,
  page: 1,
};

/** Chaves curtas em pt-BR na URL. */
export const URL_KEYS = {
  view: 'vis',
  period: 'p',
  from: 'de',
  to: 'ate',
  dayTz: 'fuso',
  search: 'q',
  event: 'ev',
  campaigns: 'camp',
  causes: 'causa',
  gateways: 'meio',
  countries: 'pais',
  domains: 'dom',
  slugs: 'pag',
  pixKeys: 'pix',
  phone: 'tel',
  fee: 'taxa',
  matchSource: 'ident',
  valueMin: 'vmin',
  valueMax: 'vmax',
  paidFrom: 'pago_de',
  paidTo: 'pago_ate',
  page: 'pg',
} as const satisfies Record<keyof RecordsFilters, string>;

/** Chaves que continuam ao trocar de projeto (o resto é específico do projeto). */
export const PORTABLE_KEYS: (keyof RecordsFilters)[] = ['view', 'period', 'from', 'to', 'search'];

export interface ParamReader {
  get(key: string): string | null;
  getAll(key: string): string[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALL_VIEWS = Object.keys(VIEW_DEFS) as RecordsView[];

function num(v: string | null): number | null {
  if (v == null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function date(v: string | null): string | null {
  return v && DATE_RE.test(v) ? v : null;
}

function oneOf<T extends string>(v: string | null, options: readonly T[]): T | null {
  return v != null && (options as readonly string[]).includes(v) ? (v as T) : null;
}

export function filtersFromParams(p: ParamReader): RecordsFilters {
  const list = (k: string) => p.getAll(k).filter((v) => v !== '');
  return {
    view: oneOf(p.get(URL_KEYS.view), ALL_VIEWS),
    period: oneOf(p.get(URL_KEYS.period), PERIOD_KEYS) ?? DEFAULT_FILTERS.period,
    from: date(p.get(URL_KEYS.from)),
    to: date(p.get(URL_KEYS.to)),
    dayTz: oneOf(p.get(URL_KEYS.dayTz), ['auto', 'sp', 'utmify'] as const) ?? 'auto',
    search: p.get(URL_KEYS.search) ?? '',
    event: p.get(URL_KEYS.event) || null,
    campaigns: list(URL_KEYS.campaigns),
    causes: list(URL_KEYS.causes),
    gateways: list(URL_KEYS.gateways),
    countries: list(URL_KEYS.countries),
    domains: list(URL_KEYS.domains),
    slugs: list(URL_KEYS.slugs),
    pixKeys: list(URL_KEYS.pixKeys),
    phone: oneOf(p.get(URL_KEYS.phone), ['com', 'sem'] as const),
    fee: oneOf(p.get(URL_KEYS.fee), ['com', 'sem'] as const),
    matchSource: oneOf(p.get(URL_KEYS.matchSource), ['lead_id', 'first_name', 'direct', 'unknown'] as const),
    valueMin: num(p.get(URL_KEYS.valueMin)),
    valueMax: num(p.get(URL_KEYS.valueMax)),
    paidFrom: date(p.get(URL_KEYS.paidFrom)),
    paidTo: date(p.get(URL_KEYS.paidTo)),
    page: Math.max(1, Math.floor(num(p.get(URL_KEYS.page)) ?? 1)),
  };
}

export type UrlParams = Record<string, string | string[] | null>;

/** Converte para queryParams do Router; `null` remove a chave (valores padrão não poluem a URL). */
export function filtersToParams(f: RecordsFilters): UrlParams {
  const out: UrlParams = {};
  (Object.keys(URL_KEYS) as (keyof RecordsFilters)[]).forEach((key) => {
    const value = f[key];
    const def = DEFAULT_FILTERS[key];
    const urlKey = URL_KEYS[key];
    if (Array.isArray(value)) {
      out[urlKey] = value.length ? [...value] : null;
    } else if (value === def || value === '' || value == null) {
      out[urlKey] = null;
    } else {
      out[urlKey] = String(value);
    }
  });
  return out;
}

/** Aplica uma mudança e volta para a página 1 (exceto quando a própria mudança é de página). */
export function patchFilters(f: RecordsFilters, patch: Partial<RecordsFilters>): RecordsFilters {
  const next = { ...f, ...patch };
  if (!('page' in patch)) next.page = 1;
  return next;
}

/** Limpa tudo o que o sheet de filtros controla, mantendo visão, período e busca. */
export function clearAdvanced(f: RecordsFilters): RecordsFilters {
  return {
    ...DEFAULT_FILTERS,
    view: f.view,
    period: f.period,
    from: f.from,
    to: f.to,
    dayTz: f.dayTz,
    search: f.search,
  };
}

export function advancedFilterCount(f: RecordsFilters): number {
  let n = 0;
  if (f.event) n++;
  if (f.campaigns.length) n++;
  if (f.causes.length) n++;
  if (f.gateways.length) n++;
  if (f.countries.length) n++;
  if (f.domains.length) n++;
  if (f.slugs.length) n++;
  if (f.pixKeys.length) n++;
  if (f.phone) n++;
  if (f.fee) n++;
  if (f.matchSource) n++;
  if (f.valueMin != null || f.valueMax != null) n++;
  if (f.paidFrom || f.paidTo) n++;
  return n;
}

export type FilterChip = { id: string; label: string; value: string; clear: Partial<RecordsFilters> };

/** Chips dos filtros ativos (abaixo da barra de ferramentas). */
export function filterChips(f: RecordsFilters, currency: string): FilterChip[] {
  const chips: FilterChip[] = [];
  const multi = (id: keyof RecordsFilters, label: string, values: string[], empty: string, fmt = (v: string) => v) => {
    if (!values.length) return;
    const shown = values.map((v) => (v === NONE ? empty : fmt(v)));
    chips.push({
      id,
      label,
      value: shown.length > 2 ? `${shown.slice(0, 2).join(', ')} +${shown.length - 2}` : shown.join(', '),
      clear: { [id]: [] } as Partial<RecordsFilters>,
    });
  };
  if (f.event) chips.push({ id: 'event', label: 'Status', value: eventLabel(f.event), clear: { event: null } });
  multi('campaigns', 'Campanha', f.campaigns, '(sem campanha)');
  multi('slugs', 'Página', f.slugs, '(sem página)', (v) => `/${v}`);
  multi('domains', 'Domínio', f.domains, '(sem domínio)');
  multi('causes', 'Causa', f.causes, '(sem causa)');
  multi('gateways', 'Meio', f.gateways, '(sem meio)', gatewayLabel);
  multi('pixKeys', 'Chave Pix', f.pixKeys, '(sem chave)');
  multi('countries', 'País', f.countries, '(sem país)');
  if (f.matchSource) {
    const label = MATCH_SOURCE_OPTIONS.find((o) => o.value === f.matchSource)?.label ?? f.matchSource;
    chips.push({ id: 'matchSource', label: 'Identificação', value: label, clear: { matchSource: null } });
  }
  if (f.phone) chips.push({ id: 'phone', label: 'Telefone', value: f.phone === 'com' ? 'com telefone' : 'sem telefone', clear: { phone: null } });
  if (f.fee) chips.push({ id: 'fee', label: 'Taxa', value: f.fee === 'com' ? 'coberta pelo doador' : 'não coberta', clear: { fee: null } });
  if (f.valueMin != null || f.valueMax != null) {
    const min = f.valueMin != null ? formatMoney(f.valueMin, currency) : null;
    const max = f.valueMax != null ? formatMoney(f.valueMax, currency) : null;
    chips.push({
      id: 'value',
      label: 'Valor',
      value: min && max ? `${min} a ${max}` : min ? `a partir de ${min}` : `até ${max}`,
      clear: { valueMin: null, valueMax: null },
    });
  }
  if (f.paidFrom || f.paidTo) {
    const fmt = (d: string) => d.split('-').reverse().join('/');
    chips.push({
      id: 'paid',
      label: 'Pago em',
      value: f.paidFrom && f.paidTo ? `${fmt(f.paidFrom)} a ${fmt(f.paidTo)}` : f.paidFrom ? `desde ${fmt(f.paidFrom)}` : `até ${fmt(f.paidTo!)}`,
      clear: { paidFrom: null, paidTo: null },
    });
  }
  return chips;
}

export interface QueryContext {
  nowMs: number;
  /** Fuso do dashboard da Utmify do projeto (horas, ex.: -7). */
  projectUtmifyOffset: number;
  modules: ProjectModules;
  /** Valores crus de utm_campaign já resolvidos a partir dos rótulos selecionados. */
  campaignRaw: string[];
}

/** Fuso efetivo da janela do dia, ou null para o dia de SP. */
export function utmifyOffsetFor(f: RecordsFilters, projectOffset: number): number | null {
  if (f.dayTz === 'sp') return null;
  if (f.dayTz === 'utmify') return projectOffset;
  return projectOffset !== -3 ? projectOffset : null;
}

export function periodSummary(f: RecordsFilters): string {
  if (f.period === 'custom' && (f.from || f.to)) {
    const fmt = (d: string | null) => (d ? d.split('-').reverse().join('/') : '…');
    return `${fmt(f.from)} – ${fmt(f.to)}`;
  }
  return periodLabel(f.period);
}

/** Máximos do schema de /records/query no backend (acima disso: 422). */
export const QUERY_LIST_LIMITS = {
  campaignIn: 2000,
  causeIn: 2000,
  gatewayIn: 2000,
  countryIn: 2000,
  slugSegments: 200,
  domainHosts: 200,
  pixKeyIn: 50,
} as const;

function applyMulti(
  p: RecordsQueryParams,
  values: string[],
  inKey: 'causeIn' | 'gatewayIn' | 'countryIn' | 'pixKeyIn' | 'slugSegments' | 'domainHosts',
  nullKey: 'causeIncludeNull' | 'gatewayIncludeNull' | 'countryIncludeNull' | 'pixKeyIncludeNull' | 'slugIncludeNull' | 'domainIncludeNull',
) {
  if (!values.length) return;
  const real = values.filter((v) => v !== NONE);
  if (real.length) p[inKey] = real.slice(0, QUERY_LIST_LIMITS[inKey]);
  if (values.includes(NONE)) p[nullKey] = true;
}

/** Monta os parâmetros do POST /funnels/:slug/records/query (sem page/pageSize). */
export function buildQueryParams(f: RecordsFilters, ctx: QueryContext): Omit<RecordsQueryParams, 'page' | 'pageSize'> {
  const p: RecordsQueryParams = { page: 1, pageSize: 1 };
  const range = periodRange(f.period, ctx.nowMs, { from: f.from, to: f.to });
  const window = effectiveWindow(range, utmifyOffsetFor(f, ctx.projectUtmifyOffset));
  if (window) {
    p.dataFrom = window.from;
    p.dataTo = window.to;
  }
  const term = f.search.trim();
  if (term) p.search = term;
  if (f.event) p.event = f.event;
  if (f.valueMin != null) p.valueMin = f.valueMin;
  if (f.valueMax != null) p.valueMax = f.valueMax;
  if (f.paidFrom) p.paidFrom = f.paidFrom;
  if (f.paidTo) p.paidTo = f.paidTo;

  if (f.campaigns.length) {
    p.campaignIn = ctx.campaignRaw.slice(0, QUERY_LIST_LIMITS.campaignIn);
    if (f.campaigns.includes(NONE)) p.campaignIncludeNull = true;
  }
  applyMulti(p, f.causes, 'causeIn', 'causeIncludeNull');
  applyMulti(p, f.gateways, 'gatewayIn', 'gatewayIncludeNull');
  applyMulti(p, f.countries, 'countryIn', 'countryIncludeNull');
  applyMulti(p, f.pixKeys, 'pixKeyIn', 'pixKeyIncludeNull');
  applyMulti(p, f.slugs, 'slugSegments', 'slugIncludeNull');
  applyMulti(p, f.domains, 'domainHosts', 'domainIncludeNull');

  if (f.phone) p.hasPhone = f.phone === 'com';
  if (f.fee) p.feeCovered = f.fee === 'com';
  if (f.matchSource) p.matchSource = f.matchSource;

  // A visão entra por último: o que ela trava sobrescreve o filtro do usuário.
  const view = f.view ?? defaultView(ctx.modules);
  Object.assign(p, VIEW_DEFS[view].base);

  const { page: _page, pageSize: _pageSize, ...rest } = p;
  void _page;
  void _pageSize;
  return rest;
}
