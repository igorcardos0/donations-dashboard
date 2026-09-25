/** Perfil de geração de cada projeto do mock. */
export interface PageDef {
  domain: string;
  slug: string;
  cause: string | null;
  weight: number;
}

export interface CampaignDef {
  /** Deve conter o padrão "SIGLA nn" para o rótulo agrupar (ex.: "RESGATE LUNA CBO 12"). */
  base: string;
  weight: number;
}

export interface Profile {
  slug: string;
  /** Checkouts por dia (média). */
  volume: number;
  currency: 'BRL' | 'USD';
  country: 'BR' | 'US';
  locale: 'br' | 'us';
  /** Gateway gravado nos checkouts. */
  gateway: string;
  /** Gateway das assinaturas mensais iniciadas pelo checkout (não sintéticas). */
  monthlyGateway: string | null;
  /** Gateway das parcelas/renovações (sintéticas). */
  installmentGateway: string | null;
  conversion: number;
  monthlyShare: number;
  installmentShare: number;
  directShare: number;
  firstNameShare: number;
  /** Fração de checkouts sem página nem redirect (visão "Automáticos"). */
  noPageShare: number;
  pages: PageDef[];
  campaigns: CampaignDef[];
  directPixKeys: string[];
  txidPrefix: string;
  /** Últimos N dias sem registros (projeto parado). */
  quietLastDays: number;
  /** Instrumentação da jornada do Pix. */
  journey: boolean;
  /** Fração de pagos já enviados (o resto fica pendente de envio). */
  sentShare: number;
}

export const HISTORY_DAYS = 60;

export const PROFILES: Record<string, Profile> = {
  'patas-do-sol': {
    slug: 'patas-do-sol',
    volume: 900,
    currency: 'BRL',
    country: 'BR',
    locale: 'br',
    gateway: 'infopago',
    monthlyGateway: 'infopago_pix_recurring',
    installmentGateway: 'infopago_pix_recurring_installment',
    conversion: 0.24,
    monthlyShare: 0.04,
    installmentShare: 0.04,
    directShare: 0.1,
    firstNameShare: 0.03,
    noPageShare: 0,
    pages: [
      { domain: 'doe.paws.example.org', slug: 'resgate-luna', cause: 'Resgate da Luna', weight: 45 },
      { domain: 'doe.paws.example.org', slug: 'castracao', cause: 'Mutirão de castração', weight: 20 },
      { domain: 'doar.paws.example.org', slug: 'racao', cause: 'Ração para o abrigo', weight: 25 },
      { domain: 'doar.paws.example.org', slug: 'mensal', cause: 'Apadrinhamento mensal', weight: 10 },
    ],
    campaigns: [
      { base: 'RESGATE LUNA CBO 12', weight: 34 },
      { base: 'RESGATE LUNA ABO 4', weight: 14 },
      { base: 'CASTRACAO CBO 7', weight: 18 },
      { base: 'RACAO SOS 21', weight: 22 },
      { base: 'MENSAL LAL 3', weight: 6 },
    ],
    directPixKeys: ['doar@paws.example.org', 'pix@paws.example.org'],
    txidPrefix: 'PATASD',
    quietLastDays: 0,
    journey: true,
    sentShare: 0.97,
  },
  'lar-dos-bigodes': {
    slug: 'lar-dos-bigodes',
    volume: 360,
    currency: 'BRL',
    country: 'BR',
    locale: 'br',
    gateway: 'woovi',
    monthlyGateway: null,
    installmentGateway: null,
    conversion: 0.2,
    monthlyShare: 0,
    installmentShare: 0,
    directShare: 0.14,
    firstNameShare: 0.06,
    noPageShare: 0,
    pages: [
      { domain: 'ajude.whiskers.example.org', slug: 'cirurgia-mingau', cause: 'Cirurgia do Mingau', weight: 60 },
      { domain: 'ajude.whiskers.example.org', slug: 'gatil', cause: 'Reforma do gatil', weight: 40 },
    ],
    campaigns: [
      { base: 'MINGAU CBO 5', weight: 55 },
      { base: 'GATIL ABO 2', weight: 35 },
      { base: 'REMKT RMK 1', weight: 10 },
    ],
    directPixKeys: ['contato@whiskers.example.org'],
    txidPrefix: 'LARDOS',
    quietLastDays: 0,
    journey: true,
    sentShare: 0.96,
  },
  daniel: {
    slug: 'daniel',
    volume: 180,
    currency: 'BRL',
    country: 'BR',
    locale: 'br',
    gateway: 'infopago',
    monthlyGateway: 'infopago_pix_recurring',
    installmentGateway: 'infopago_pix_recurring_installment',
    conversion: 0.3,
    monthlyShare: 0.15,
    installmentShare: 0.08,
    directShare: 0.06,
    firstNameShare: 0.02,
    noPageShare: 0.3,
    pages: [
      { domain: 'daniel.example.org', slug: 'campanha', cause: 'Tratamento do Daniel', weight: 70 },
      { domain: 'ajuda.example.org', slug: 'daniel', cause: 'Tratamento do Daniel', weight: 30 },
    ],
    campaigns: [
      { base: 'DANIEL CBO 9', weight: 70 },
      { base: 'DANIEL ABO 3', weight: 30 },
    ],
    directPixKeys: ['daniel@example.org'],
    txidPrefix: 'DANIEL',
    quietLastDays: 0,
    journey: false,
    sentShare: 0.5,
  },
  'kind-paws': {
    slug: 'kind-paws',
    volume: 90,
    currency: 'USD',
    country: 'US',
    locale: 'us',
    gateway: 'givewp',
    monthlyGateway: 'givewp_recurring',
    installmentGateway: null,
    conversion: 0.32,
    monthlyShare: 0.12,
    installmentShare: 0,
    directShare: 0,
    firstNameShare: 0,
    noPageShare: 0,
    pages: [
      { domain: 'donate.kindpaws.example.org', slug: 'rescue-bella', cause: 'Bella rescue', weight: 70 },
      { domain: 'donate.kindpaws.example.org', slug: 'monthly', cause: 'Monthly sponsor', weight: 30 },
    ],
    campaigns: [
      { base: 'BELLA US 8', weight: 65 },
      { base: 'BELLA ES 2', weight: 35 },
    ],
    directPixKeys: [],
    txidPrefix: 'KINDPA',
    quietLastDays: 0,
    journey: false,
    sentShare: 0.95,
  },
  'recanto-verde': {
    slug: 'recanto-verde',
    volume: 140,
    currency: 'BRL',
    country: 'BR',
    locale: 'br',
    gateway: 'iugu',
    monthlyGateway: null,
    installmentGateway: null,
    conversion: 0.22,
    monthlyShare: 0,
    installmentShare: 0,
    directShare: 0.05,
    firstNameShare: 0,
    noPageShare: 0,
    pages: [{ domain: 'doe.recantoverde.org', slug: 'santuario', cause: 'Manutenção do santuário', weight: 100 }],
    campaigns: [{ base: 'SANTUARIO CBO 1', weight: 100 }],
    directPixKeys: ['doe@recantoverde.org'],
    txidPrefix: 'RECANT',
    quietLastDays: 20,
    journey: false,
    sentShare: 0.9,
  },
};
