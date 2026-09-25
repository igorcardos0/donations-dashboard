import type { DomainConfig, Funnel, SlugConfig } from '@core/models';

/**
 * Herança das configurações de envio (Utmify e Meta), igual ao backend
 * (dynamic-funnels.service.ts → resolve*Config e sendToUtmify):
 *
 *   página → cenário → cenário-base → padrão do projeto → padrão fixo
 *
 * Campo vazio = herda. Cada valor efetivo vem com a origem, para a interface
 * mostrar "herdado de …".
 */

export type ScenarioKey = 'checkout' | 'directPix' | 'wooviPix' | 'card' | 'recurring';
export type TrackField = 'token' | 'platform' | 'label' | 'code' | 'suffix' | 'tracking' | 'pixel';
/** De onde vem o valor efetivo. 'own' = preenchido neste nível. */
export type Source = 'own' | 'project' | ScenarioKey | 'default';

export interface Resolved<T = string | number | null> {
  value: T;
  source: Source;
}

export interface ScenarioDef {
  key: ScenarioKey;
  title: string;
  description: string;
  /** Prefixo das colunas do projeto (leadMatch → leadMatchUtmifyTokenId...). */
  prefix: 'leadMatch' | 'directDonation' | 'wooviDirectDonation' | 'directDonationCard' | 'recurring';
  /** Liga/desliga o cenário inteiro (quando existe). */
  enabledKey?: keyof Funnel;
  fields: TrackField[];
  /** Cenário de onde herda cada campo (ausente = padrão do projeto). */
  inherits: Partial<Record<TrackField, ScenarioKey>>;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    key: 'checkout',
    title: 'Checkout',
    description: 'Doação paga pelo Pix gerado no checkout (identificada pelo lead_id).',
    prefix: 'leadMatch',
    fields: ['token', 'platform', 'label', 'code', 'suffix', 'pixel'],
    inherits: {},
  },
  {
    key: 'directPix',
    title: 'Pix direto',
    description: 'Pix feito direto numa chave do projeto, sem passar pelo checkout. Sem dados do doador: a Meta recebe só valor e horário.',
    prefix: 'directDonation',
    enabledKey: 'directDonationEnabled',
    fields: ['token', 'platform', 'label', 'code', 'suffix', 'tracking', 'pixel'],
    inherits: { pixel: 'checkout' },
  },
  {
    key: 'wooviPix',
    title: 'Pix direto (Woovi)',
    description: 'Pix recebido nas chaves estáticas da Woovi (evento TRANSACTION_RECEIVED).',
    prefix: 'wooviDirectDonation',
    enabledKey: 'wooviDirectDonationEnabled',
    fields: ['token', 'platform', 'label', 'code', 'suffix', 'tracking', 'pixel'],
    inherits: { pixel: 'checkout' },
  },
  {
    key: 'card',
    title: 'Cartão (GiveWP)',
    description: 'Doação por cartão no GiveWP. O que ficar vazio usa o do Pix direto.',
    prefix: 'directDonationCard',
    fields: ['token', 'platform', 'label', 'code', 'suffix', 'tracking', 'pixel'],
    inherits: { token: 'directPix', platform: 'directPix', label: 'directPix', code: 'directPix', suffix: 'directPix', tracking: 'directPix', pixel: 'directPix' },
  },
  {
    key: 'recurring',
    title: 'Recorrente (Pix Automático)',
    description: 'Primeiro pagamento da doação recorrente. As parcelas seguintes não são enviadas.',
    prefix: 'recurring',
    fields: ['token', 'platform', 'label', 'code', 'suffix', 'pixel'],
    inherits: { token: 'checkout', platform: 'checkout', label: 'checkout', code: 'checkout', pixel: 'checkout' },
  },
];

export const SCENARIO_TITLES: Record<ScenarioKey, string> = Object.fromEntries(SCENARIOS.map((s) => [s.key, s.title])) as Record<
  ScenarioKey,
  string
>;

const FIELD_SUFFIX: Record<TrackField, string> = {
  token: 'UtmifyTokenId',
  platform: 'UtmifyPlatform',
  label: 'ProductLabel',
  code: 'ProductCode',
  suffix: 'ProductSuffix',
  tracking: 'TrackingLabel',
  pixel: 'PixelKey',
};

/** Nome da coluna do projeto: ('directDonation', 'token') → 'directDonationUtmifyTokenId'. */
export function scenarioKey(def: Pick<ScenarioDef, 'prefix'>, field: TrackField): keyof Funnel {
  return `${def.prefix}${FIELD_SUFFIX[field]}` as keyof Funnel;
}

export function scenarioFlagKeys(def: Pick<ScenarioDef, 'prefix'>): { utmify: keyof Funnel; capi: keyof Funnel } {
  return { utmify: `${def.prefix}UtmifyEnabled` as keyof Funnel, capi: `${def.prefix}CapiEnabled` as keyof Funnel };
}

/** Valores de envio (o projeto salvo ou o formulário em edição). */
export type TrackingValues = Partial<Record<keyof Funnel, unknown>> & Pick<Funnel, 'name' | 'funnelKey'>;

function isSet(v: unknown): boolean {
  return v != null && !(typeof v === 'string' && v.trim() === '');
}

function clean(v: unknown): string | number | null {
  if (!isSet(v)) return null;
  return typeof v === 'string' ? v.trim() : (v as number);
}

export type ResolvedFields = Record<TrackField, Resolved>;

/** Padrão do projeto, já com os padrões fixos do backend. */
export function resolveProject(v: TrackingValues): ResolvedFields {
  const own = (key: keyof Funnel, fallback: Resolved): Resolved => (isSet(v[key]) ? { value: clean(v[key]), source: 'project' } : fallback);
  const platform = own('utmifyPlatform', { value: v.name || null, source: 'default' });
  return {
    token: own('utmifyTokenId', { value: null, source: 'default' }),
    platform,
    label: own('productLabel', { value: platform.value, source: platform.source === 'project' ? 'project' : 'default' }),
    code: own('productCode', { value: 'donation', source: 'default' }),
    suffix: { value: null, source: 'default' },
    tracking: { value: null, source: 'default' },
    pixel: { value: v.funnelKey || null, source: 'default' },
  };
}

/** Valores efetivos de um cenário e a origem de cada um. */
export function resolveScenario(v: TrackingValues, key: ScenarioKey): ResolvedFields {
  const def = SCENARIOS.find((s) => s.key === key)!;
  const project = resolveProject(v);
  const parents = new Map<ScenarioKey, ResolvedFields>();
  const parent = (k: ScenarioKey) => {
    if (!parents.has(k)) parents.set(k, resolveScenario(v, k));
    return parents.get(k)!;
  };
  const out = {} as ResolvedFields;
  for (const field of ['token', 'platform', 'label', 'code', 'suffix', 'tracking', 'pixel'] as TrackField[]) {
    const raw = def.fields.includes(field) ? v[scenarioKey(def, field)] : null;
    if (isSet(raw)) {
      out[field] = { value: clean(raw), source: 'own' };
      continue;
    }
    const from = def.inherits[field];
    const inherited = from ? parent(from)[field] : project[field];
    out[field] = inherited.source === 'own' ? { value: inherited.value, source: from! } : inherited;
  }
  // Padrões específicos do backend.
  if (key === 'recurring' && out.suffix.source === 'default') out.suffix = { value: 'Pix Recorrente', source: 'default' };
  if ((key === 'directPix' || key === 'wooviPix') && out.tracking.source === 'default') {
    out.tracking = {
      value: out.label.source !== 'default' ? out.label.value : out.platform.source !== 'default' ? out.platform.value : `${v.name} Pix`,
      source: 'default',
    };
  }
  return out;
}

/** "SOS Luna R$ {valor} Pix Direto" — como o nome do produto chega na Utmify. */
export function productPreview(label: unknown, suffix: unknown, currency: 'BRL' | 'USD' = 'BRL'): string {
  const symbol = currency === 'USD' ? '$' : 'R$';
  const base = `${clean(label) ?? ''} ${symbol} {valor}`.trim();
  return isSet(suffix) ? `${base} ${clean(suffix)}` : base;
}

export function sourceLabel(source: Source): string {
  switch (source) {
    case 'own':
      return 'definido aqui';
    case 'project':
      return 'herdado do Projeto';
    case 'default':
      return 'padrão';
    default:
      return `herdado de ${SCENARIO_TITLES[source]}`;
  }
}

/** Cenários que fazem sentido para o projeto (região e gateway). */
export function scenariosFor(f: Pick<Funnel, 'donationRegionUs' | 'webhookProvider' | 'wooviDirectDonationEnabled'>): ScenarioDef[] {
  if (f.donationRegionUs) return SCENARIOS.filter((s) => s.key === 'checkout' || s.key === 'directPix' || s.key === 'card');
  return SCENARIOS.filter((s) => s.key !== 'wooviPix' || f.webhookProvider === 'woovi' || f.wooviDirectDonationEnabled);
}

// ---------- Por domínio ----------

export function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');
}

/**
 * Envio por domínio (só o "Enviar" da conferência manual): não herda do
 * projeto nem dos cenários, cai direto nos padrões fixos (dispatchDomainSend).
 */
export function resolveDomain(
  c: Partial<Record<'token' | 'platform' | 'label' | 'code' | 'suffix' | 'pixel', unknown>>,
  funnel: Pick<Funnel, 'name' | 'funnelKey'>,
): ResolvedFields {
  const pick = (v: unknown, fallback: string | number | null): Resolved => (isSet(v) ? { value: clean(v), source: 'own' } : { value: fallback, source: 'default' });
  const platform = pick(c.platform, funnel.name);
  return {
    token: pick(c.token, null),
    platform,
    label: pick(c.label, platform.value),
    code: pick(c.code, 'donation'),
    suffix: pick(c.suffix, null),
    tracking: { value: null, source: 'default' },
    pixel: pick(c.pixel, funnel.funnelKey),
  };
}

export function emptyDomainConfig(domain: string): DomainConfig {
  return {
    domain,
    utmifyEnabled: false,
    utmifyTokenId: null,
    capiEnabled: false,
    pixelKey: null,
    utmifyPlatform: null,
    productLabel: null,
    productCode: '01',
    productSuffix: null,
  };
}

/** Domínios com doação de campanha ∪ configurações salvas, em ordem. A salva vence. */
export function mergeDomainConfigs(discovered: string[], saved: DomainConfig[]): DomainConfig[] {
  const map = new Map<string, DomainConfig>();
  for (const d of discovered) map.set(normalizeDomain(d), emptyDomainConfig(normalizeDomain(d)));
  for (const c of saved) map.set(normalizeDomain(c.domain), { ...emptyDomainConfig(c.domain), ...c, domain: normalizeDomain(c.domain) });
  return [...map.values()].filter((c) => c.domain).sort((a, b) => a.domain.localeCompare(b.domain));
}

// ---------- Por página ----------

/** Nova página: envia tudo e herda tudo do cenário (equivale a não ter configuração). */
export function emptySlugConfig(pageSlug: string, pageDomain: string): SlugConfig {
  return {
    pageSlug,
    pageDomain,
    utmifyPlatform: null,
    utmifyEnabled: true,
    utmifyTokenId: null,
    capiEnabled: true,
    pixelKeys: [],
    productLabel: null,
    productCode: null,
  };
}

/** A página muda algo em relação ao cenário Checkout? */
export function hasSlugOverride(c: SlugConfig): boolean {
  return (
    !c.utmifyEnabled ||
    !c.capiEnabled ||
    c.utmifyTokenId != null ||
    c.pixelKeys.length > 0 ||
    isSet(c.productLabel) ||
    isSet(c.productCode) ||
    isSet(c.utmifyPlatform)
  );
}

export interface SlugSavePlan {
  payload: SlugConfig[];
  /** Páginas salvas antes que deixam de ter configuração (o backend apaga). */
  removed: string[];
  /** Páginas que ficam sem nenhum envio. */
  silenced: string[];
  added: string[];
  changed: string[];
}

function sameSlugConfig(a: SlugConfig, b: SlugConfig): boolean {
  const norm = (c: SlugConfig) =>
    JSON.stringify([c.utmifyEnabled, c.capiEnabled, c.utmifyTokenId, [...c.pixelKeys].sort(), clean(c.productLabel), clean(c.productCode), clean(c.utmifyPlatform)]);
  return norm(a) === norm(b);
}

/**
 * PUT /slug-configs substitui tudo do domínio: o que não for no payload é
 * apagado. O plano diz o que acontece antes de salvar.
 */
export function planSlugSave(saved: SlugConfig[], cards: SlugConfig[], pageDomain: string): SlugSavePlan {
  const payload = cards
    .map((c) => ({
      ...c,
      pageDomain,
      utmifyPlatform: clean(c.utmifyPlatform) as string | null,
      productLabel: clean(c.productLabel) as string | null,
      productCode: clean(c.productCode) as string | null,
    }))
    .sort((a, b) => (a.pageSlug === '') !== (b.pageSlug === '') ? (a.pageSlug === '' ? 1 : -1) : a.pageSlug.localeCompare(b.pageSlug));
  const kept = new Set(payload.map((c) => c.pageSlug));
  const before = new Map(saved.map((c) => [c.pageSlug, c]));
  return {
    payload,
    removed: saved.filter((c) => !kept.has(c.pageSlug)).map((c) => c.pageSlug),
    silenced: payload.filter((c) => !c.utmifyEnabled && !c.capiEnabled).map((c) => c.pageSlug),
    added: payload.filter((c) => !before.has(c.pageSlug)).map((c) => c.pageSlug),
    changed: payload.filter((c) => before.has(c.pageSlug) && !sameSlugConfig(before.get(c.pageSlug)!, c)).map((c) => c.pageSlug),
  };
}

/**
 * Subdomínio que identifica o domínio da página nas configurações por página
 * (backend: common/page-slug.ts → extractSubdomainLabel): "doar.projeto.org" → "doar".
 * Host sem subdomínio, IP ou localhost → '' (vale "qualquer domínio").
 */
export function subdomainLabel(host: string | null | undefined): string {
  const h = (host ?? '').trim().toLowerCase().replace(/^www\./, '');
  if (!h || h === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return '';
  const parts = h.split('.');
  return parts.length >= 3 ? parts[0] : '';
}

export function pageLabel(pageSlug: string): string {
  return pageSlug ? `/${pageSlug}` : '(sem página)';
}
