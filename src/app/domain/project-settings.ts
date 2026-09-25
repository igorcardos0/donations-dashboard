import type { Funnel } from '@core/models';

/**
 * Regras do cadastro de projeto portadas de abrigos-manager.tsx (painel Next)
 * e do schema do backend (funnels.schema.ts).
 */

/** Identificador: minúsculas, números e hífen, até 40 (M:937). */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugIssue(slug: string): string | null {
  if (!slug) return 'Informe o identificador.';
  if (slug.length < 2 || slug.length > 40) return 'Use de 2 a 40 caracteres.';
  if (!SLUG_PATTERN.test(slug)) return 'Use só letras minúsculas, números e hífen (sem hífen no começo ou no fim).';
  return null;
}

/** Chave interna (e chave de pixels padrão): "patas-do-sol" → "PATAS_DO_SOL". */
export function funnelKeyFor(slug: string): string {
  return slug.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

/** Marcador do TXID: chave sem "_", 6 primeiros caracteres. */
export function txidMarkerFor(slug: string): string {
  return funnelKeyFor(slug).replace(/_/g, '').slice(0, 6);
}

export function icTableFor(slug: string): string {
  return `ic_${slug.replace(/-/g, '_')}`;
}

/** Grupo de pixels como o backend grava (normalizeFunnel): MAIÚSCULAS, não alfanumérico → "_", sem "_" nas pontas. */
export function normalizePixelKey(key: string): string {
  return key.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64);
}

/** Texto do formulário → payload: vazio vira null (M:1284). */
export function textOrNull(value: string | null | undefined): string | null {
  const t = (value ?? '').trim();
  return t ? t : null;
}

/** Id do seletor ('' = nenhum) → payload. */
export function idOrNull(value: string | number | null | undefined): number | null {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Chaves Pix: uma por linha (aceita vírgula e ponto e vírgula), sem repetição (S:81). */
export function normalizePixKeys(text: string): string | null {
  const keys = [...new Set(text.split(/[\n,;]+/).map((k) => k.trim()).filter(Boolean))].map((k) => k.slice(0, 120));
  return keys.length ? keys.join('\n') : null;
}

export function pixKeyList(value: string | null | undefined): string[] {
  return (value ?? '').split(/\s*[\n,;]+\s*/).filter(Boolean);
}

export const URL_PATTERN = /^https?:\/\/\S+$/i;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Quantidade de pessoas (termômetro): só dígitos, ≥ 0 (M:930). */
export function parsePeopleCount(raw: string): number | null {
  const digits = raw.replace(/\D/g, '');
  return digits ? Math.round(Number(digits)) : null;
}

/** Só as chaves cujo valor mudou em relação ao projeto salvo (PATCH parcial). */
export function changedFields<T extends object>(funnel: Partial<Funnel>, next: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(next) as [keyof T & string, T[keyof T & string]][]) {
    const current = (funnel as Record<string, unknown>)[key];
    if (JSON.stringify(current ?? null) !== JSON.stringify(value ?? null)) out[key] = value;
  }
  return out;
}

// ---------- Opções ----------

export const DASHBOARD_TZ_OPTIONS = [
  { value: -3, label: 'GMT-3 · Brasília' },
  { value: -4, label: 'GMT-4' },
  { value: -5, label: 'GMT-5 · Leste (EUA)' },
  { value: -6, label: 'GMT-6 · Central (EUA)' },
  { value: -7, label: 'GMT-7 · Montanha (EUA)' },
] as const;

export function timezoneLabel(offset: number): string {
  return DASHBOARD_TZ_OPTIONS.find((o) => o.value === offset)?.label ?? `GMT${offset >= 0 ? '+' : ''}${offset}`;
}

export const INFOPAGO_ACCOUNTS = [
  { value: 'sos_animal_help', label: 'SOS Animal Help' },
  { value: 'sos_human_help', label: 'SOS Human Help' },
] as const;

export type WebhookProvider = 'infopago' | 'woovi' | 'iugu';

export const PROVIDERS: { value: WebhookProvider; label: string; description: string }[] = [
  { value: 'infopago', label: 'InfoPago', description: 'Pix pelo checkout e Pix direto nas chaves do projeto.' },
  { value: 'woovi', label: 'Woovi', description: 'Pix pela Woovi; o Pix direto cai nas chaves estáticas da Woovi.' },
  { value: 'iugu', label: 'Iugu', description: 'Cobranças pela Iugu.' },
];

export function providerLabel(funnel: Pick<Funnel, 'webhookProvider' | 'donationRegionUs'>): string {
  if (funnel.donationRegionUs) return 'GiveWP (cartão, USD)';
  return PROVIDERS.find((p) => p.value === funnel.webhookProvider)?.label ?? funnel.webhookProvider;
}

export function isStorageKind(kind: string | null | undefined): boolean {
  return (kind ?? 'full') !== 'full';
}

// ---------- URLs de webhook ----------

export interface WebhookUrl {
  key: string;
  label: string;
  url: string;
  hint: string;
}

export function absoluteApiUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

/** URLs que o projeto precisa cadastrar em cada gateway (checklist de Pagamentos). */
export function webhookUrls(
  funnel: Pick<Funnel, 'slug' | 'webhookProvider' | 'donationRegionUs' | 'wooviDirectDonationEnabled' | 'webhookInfopagoDirectApiPath' | 'icApiPath' | 'kind'>,
  base: string,
): WebhookUrl[] {
  const urls: WebhookUrl[] = [];
  const url = (path: string) => absoluteApiUrl(base, path);
  if (funnel.donationRegionUs) {
    urls.push({
      key: 'givewp',
      label: 'GiveWP',
      url: url('/api/wh/givewp'),
      hint: 'Cadastre no GiveWP do site. O segredo do GiveWP é global (fica no servidor).',
    });
  } else {
    urls.push({
      key: 'infopago',
      label: 'InfoPago — recebimento (checkout e Pix direto)',
      url: url(funnel.webhookInfopagoDirectApiPath || `/api/wh/infopago/direct/${funnel.slug}`),
      hint: 'Em "Recebimento" na conta InfoPago. Envie o segredo no cabeçalho X-Webhook-Token ou como ?key=SEGREDO.',
    });
    if (funnel.webhookProvider === 'woovi' || funnel.wooviDirectDonationEnabled) {
      urls.push({
        key: 'woovi',
        label: 'Woovi — Pix direto (TRANSACTION_RECEIVED)',
        url: url('/api/wh/woovi/direct'),
        hint: 'Mesma URL para todos os projetos. Authorization = token da conta Woovi (fixo no servidor).',
      });
    }
    if (funnel.webhookProvider === 'woovi') {
      urls.push({ key: 'woovi-charge', label: 'Woovi — cobranças', url: url('/api/wh/woovi'), hint: 'Mesma URL para todos os projetos.' });
    }
    if (funnel.webhookProvider === 'iugu') {
      urls.push({ key: 'iugu', label: 'Iugu', url: url('/api/wh/iugu'), hint: 'Gatilhos de fatura paga na conta Iugu.' });
    }
  }
  if (!isStorageKind(funnel.kind)) {
    urls.push({
      key: 'ic',
      label: 'Página de doação (checkout iniciado e dados do termômetro)',
      url: url(funnel.icApiPath || `/api/ic/${funnel.slug}`),
      hint: 'Usada pelo site do projeto; não é cadastrada no gateway.',
    });
  }
  return urls;
}
