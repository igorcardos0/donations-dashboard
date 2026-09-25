/**
 * Tipos de projeto (funil) e consultas de registros.
 * Portados sem alteração de webhooks-next-front/src/lib/funnels.ts — o contrato
 * precisa bater com o backend NestJS. Acréscimos marcados com [novo].
 */
import type { IshLunaRecord } from './record';

export type Funnel = {
  id: number;
  name: string;
  slug: string;
  funnelKey: string;
  icTableName: string;
  /** Tabela de payloads dos webhooks do projeto (wh_<slug>). */
  webhookTableName: string;
  icApiPath: string;
  webhookSharedApiPath: string;
  txidFlowMarker: string;
  utmifyPlatform: string | null;
  productLabel: string | null;
  productCode: string | null;
  leadMatchPixelKey: string | null;
  leadMatchProductSuffix: string | null;
  leadMatchUtmifyTokenPreview: string | null;
  leadMatchUtmifyTokenId: number | null;
  leadMatchUtmifyPlatform: string | null;
  leadMatchProductLabel: string | null;
  leadMatchProductCode: string | null;
  leadMatchUtmifyEnabled: boolean;
  leadMatchCapiEnabled: boolean;
  utmifyTokenPreview: string | null;
  utmifyTokenId: number | null;
  firstNameFallbackEnabled: boolean;
  firstNameFallbackPixelKey: string | null;
  firstNameFallbackUtmifyPlatform: string | null;
  firstNameFallbackProductLabel: string | null;
  firstNameFallbackProductCode: string | null;
  firstNameFallbackProductSuffix: string | null;
  firstNameFallbackUtmifyTokenPreview: string | null;
  firstNameFallbackUtmifyTokenId: number | null;
  firstNameFallbackUtmifyEnabled: boolean;
  firstNameFallbackCapiEnabled: boolean;
  directDonationEnabled: boolean;
  directDonationUtmifyPlatform: string | null;
  directDonationProductLabel: string | null;
  directDonationProductCode: string | null;
  directDonationProductSuffix: string | null;
  directDonationTrackingLabel: string | null;
  directDonationCardProductSuffix: string | null;
  directDonationCardTrackingLabel: string | null;
  directDonationCardUtmifyTokenPreview: string | null;
  directDonationCardUtmifyTokenId: number | null;
  directDonationCardUtmifyPlatform: string | null;
  directDonationCardProductLabel: string | null;
  directDonationCardProductCode: string | null;
  directDonationCardUtmifyEnabled: boolean;
  directDonationCardCapiEnabled: boolean;
  directDonationCardPixelKey: string | null;
  directDonationUtmifyTokenPreview: string | null;
  directDonationUtmifyTokenId: number | null;
  directDonationUtmifyEnabled: boolean;
  directDonationCapiEnabled: boolean;
  directDonationPixelKey: string | null;
  // Pix direto via WOOVI (TRANSACTION_RECEIVED) — família separada da acima,
  // mesmo shape, pra pixel/produto/token diferentes por gateway.
  wooviDirectDonationEnabled: boolean;
  wooviDirectDonationUtmifyPlatform: string | null;
  wooviDirectDonationProductLabel: string | null;
  wooviDirectDonationProductCode: string | null;
  wooviDirectDonationProductSuffix: string | null;
  wooviDirectDonationTrackingLabel: string | null;
  wooviDirectDonationUtmifyTokenPreview: string | null;
  wooviDirectDonationUtmifyTokenId: number | null;
  wooviDirectDonationUtmifyEnabled: boolean;
  wooviDirectDonationCapiEnabled: boolean;
  wooviDirectDonationPixelKey: string | null;
  recurringUtmifyPlatform: string | null;
  recurringProductLabel: string | null;
  recurringProductCode: string | null;
  recurringProductSuffix: string | null;
  recurringUtmifyTokenPreview: string | null;
  recurringUtmifyTokenId: number | null;
  recurringCapiEnabled: boolean;
  recurringUtmifyEnabled: boolean;
  recurringPixelKey: string | null;
  donationRegionUs: boolean;
  givewpFormId: string | null;
  givewpMonthlyFormId: string | null;
  donationThankYouUrl: string | null;
  // Celular/WhatsApp de contato do projeto (o site busca dinamicamente, ex.:
  // via GET /api/ic/:slug, em vez de ficar hardcoded no forms.html).
  phone: string | null;
  // Instagram (@usuário + URL do perfil) e Facebook (URL da página) do
  // projeto, mesmo padrão do `phone` acima.
  instagramHandle: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  // E-mail de contato público do projeto, mesmo padrão do `phone` acima.
  email: string | null;
  // Contato segmentado por país (US/ES) — mesmo padrão dos campos base acima.
  // Null = a página US/ES cai no valor base (BR).
  phoneUs: string | null;
  phoneEs: string | null;
  instagramHandleUs: string | null;
  instagramHandleEs: string | null;
  instagramUrlUs: string | null;
  instagramUrlEs: string | null;
  facebookUrlUs: string | null;
  facebookUrlEs: string | null;
  emailUs: string | null;
  emailEs: string | null;
  transfeeraPixKey: string | null;
  transfeeraPixKeys: string | null;
  // Chaves Pix cadastradas na WOOVI do projeto (mesmo padrão de
  // transfeeraPixKey/transfeeraPixKeys) — é contra elas que o backend roteia o
  // Pix direto na chave estática (webhook TRANSACTION_RECEIVED, sem checkout).
  wooviPixKey: string | null;
  wooviPixKeys: string | null;
  // Termômetro de arrecadação exibido no HTML do projeto (via GET /api/ic/<slug>).
  // Config editada no painel, em REAIS/inteiro (o backend converte p/ centavos):
  showcaseGoal: number | null;
  showcaseInitialRaised: number | null;
  showcaseDailyRaisedMin: number | null;
  showcaseDailyRaisedMax: number | null;
  showcaseInitialSupporters: number | null;
  showcaseDailySupportersMin: number | null;
  showcaseDailySupportersMax: number | null;
  // Calculado pelo backend a cada leitura (âncora = dia 1 do mês, 00:00 UTC).
  showcaseRaised: number | null;
  showcaseSupporters: number | null;
  showcasePercent: number | null;
  kind: string;
  infopagoAccount: string;
  // Gateway de pagamento do projeto ('infopago' | 'woovi'). Passo 1: só a
  // escolha no painel; nada consome ainda.
  webhookProvider: string;
  webhookInfopagoDirectApiPath: string;
  webhookSecretPreview: string | null;
  utmifyEnabled: boolean;
  // Fuso do dashboard da Utmify deste projeto, em horas (-3 = GMT-3). Espelha a
  // conta de anúncio; pré-seleciona a conferência no painel.
  utmifyDashboardTimezone: number;
  capiEnabled: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  /** [novo] Módulos por projeto (ver docs/backend/03-modulos-por-projeto.md). */
  modules?: ProjectModules | null;
  /** Conta de anúncio da Meta ligada ao projeto (régua de ROI). */
  metaAdAccountId?: string | null;
  metaAdAccountLabel?: string | null;
}

/** Resumo do projeto que acompanha GET /funnels/:slug/records (funnels.service → FunnelSummary). */
export type FunnelSummary = {
  id: number;
  slug: string;
  name: string;
  metaAdAccountId: string | null;
  utmifyDashboardTimezone: number;
  currency: string;
};

/** [novo] Módulos opcionais por projeto — substituem o hack MANUAL_FUNNEL_SLUG = 'daniel'. */
export type ProjectModules = {
  manualRecords: boolean;
  appAttribution: boolean;
  recordViews: 'standard' | 'campaign_split';
  manualPaymentConfirmation: boolean;
};

export type CreateFunnelPayload = {
  name: string;
  slug: string;
  utmifyTokenId: number | null;
  utmifyPlatform: string | null;
  productLabel: string | null;
  productCode: string | null;
  leadMatchPixelKey: string | null;
  leadMatchProductSuffix: string | null;
  firstNameFallbackEnabled: boolean;
  firstNameFallbackPixelKey: string | null;
  firstNameFallbackUtmifyTokenId: number | null;
  firstNameFallbackUtmifyPlatform: string | null;
  firstNameFallbackProductLabel: string | null;
  firstNameFallbackProductCode: string | null;
  firstNameFallbackProductSuffix: string | null;
  directDonationEnabled: boolean;
  directDonationUtmifyTokenId: number | null;
  directDonationUtmifyPlatform: string | null;
  directDonationProductLabel: string | null;
  directDonationProductCode: string | null;
  directDonationProductSuffix: string | null;
  directDonationTrackingLabel: string | null;
  directDonationCardProductSuffix?: string | null;
  directDonationCardTrackingLabel?: string | null;
  directDonationCardUtmifyTokenId?: number | null;
  directDonationCardUtmifyPlatform?: string | null;
  directDonationCardProductLabel?: string | null;
  directDonationCardProductCode?: string | null;
  directDonationCardUtmifyEnabled?: boolean;
  directDonationCardCapiEnabled?: boolean;
  directDonationCardPixelKey?: string | null;
  directDonationUtmifyEnabled?: boolean;
  directDonationCapiEnabled?: boolean;
  directDonationPixelKey?: string | null;
  wooviDirectDonationEnabled?: boolean;
  wooviDirectDonationUtmifyTokenId?: number | null;
  wooviDirectDonationUtmifyPlatform?: string | null;
  wooviDirectDonationProductLabel?: string | null;
  wooviDirectDonationProductCode?: string | null;
  wooviDirectDonationProductSuffix?: string | null;
  wooviDirectDonationTrackingLabel?: string | null;
  wooviDirectDonationUtmifyEnabled?: boolean;
  wooviDirectDonationCapiEnabled?: boolean;
  wooviDirectDonationPixelKey?: string | null;
  wooviPixKey?: string | null;
  wooviPixKeys?: string | null;
  recurringUtmifyTokenId?: number | null;
  recurringUtmifyPlatform?: string | null;
  recurringProductLabel?: string | null;
  recurringProductCode?: string | null;
  recurringProductSuffix?: string | null;
  recurringCapiEnabled?: boolean;
  recurringUtmifyEnabled?: boolean;
  recurringPixelKey?: string | null;
  donationRegionUs?: boolean;
  givewpFormId?: string | null;
  givewpMonthlyFormId?: string | null;
  donationThankYouUrl?: string | null;
  phone?: string | null;
  instagramHandle?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  email?: string | null;
  phoneUs?: string | null;
  phoneEs?: string | null;
  instagramHandleUs?: string | null;
  instagramHandleEs?: string | null;
  instagramUrlUs?: string | null;
  instagramUrlEs?: string | null;
  facebookUrlUs?: string | null;
  facebookUrlEs?: string | null;
  emailUs?: string | null;
  emailEs?: string | null;
  transfeeraPixKey?: string | null;
  transfeeraPixKeys?: string | null;
  // Termômetro de arrecadação: config em REAIS/inteiro (o backend converte
  // meta/valores p/ centavos). null = limpa.
  showcaseGoal?: number | null;
  showcaseInitialRaised?: number | null;
  showcaseDailyRaisedMin?: number | null;
  showcaseDailyRaisedMax?: number | null;
  showcaseInitialSupporters?: number | null;
  showcaseDailySupportersMin?: number | null;
  showcaseDailySupportersMax?: number | null;
  kind?: string;
  infopagoAccount?: string;
  webhookSecret: string | null;
  webhookProvider?: 'infopago' | 'woovi' | 'iugu';
  utmifyEnabled?: boolean;
  utmifyDashboardTimezone?: number;
  capiEnabled?: boolean;
  isActive: boolean;
}

export type UpdateFunnelPayload = {
  name?: string;
  utmifyTokenId?: number | null;
  utmifyPlatform?: string | null;
  productLabel?: string | null;
  productCode?: string | null;
  leadMatchPixelKey?: string | null;
  leadMatchProductSuffix?: string | null;
  leadMatchUtmifyTokenId?: number | null;
  leadMatchUtmifyPlatform?: string | null;
  leadMatchProductLabel?: string | null;
  leadMatchProductCode?: string | null;
  leadMatchUtmifyEnabled?: boolean;
  leadMatchCapiEnabled?: boolean;
  firstNameFallbackEnabled?: boolean;
  firstNameFallbackPixelKey?: string | null;
  firstNameFallbackUtmifyTokenId?: number | null;
  firstNameFallbackUtmifyPlatform?: string | null;
  firstNameFallbackProductLabel?: string | null;
  firstNameFallbackProductCode?: string | null;
  firstNameFallbackProductSuffix?: string | null;
  firstNameFallbackUtmifyEnabled?: boolean;
  firstNameFallbackCapiEnabled?: boolean;
  directDonationEnabled?: boolean;
  directDonationUtmifyTokenId?: number | null;
  directDonationUtmifyPlatform?: string | null;
  directDonationProductLabel?: string | null;
  directDonationProductCode?: string | null;
  directDonationProductSuffix?: string | null;
  directDonationTrackingLabel?: string | null;
  directDonationCardProductSuffix?: string | null;
  directDonationCardTrackingLabel?: string | null;
  directDonationCardUtmifyTokenId?: number | null;
  directDonationCardUtmifyPlatform?: string | null;
  directDonationCardProductLabel?: string | null;
  directDonationCardProductCode?: string | null;
  directDonationCardUtmifyEnabled?: boolean;
  directDonationCardCapiEnabled?: boolean;
  directDonationCardPixelKey?: string | null;
  directDonationUtmifyEnabled?: boolean;
  directDonationCapiEnabled?: boolean;
  directDonationPixelKey?: string | null;
  wooviDirectDonationEnabled?: boolean;
  wooviDirectDonationUtmifyTokenId?: number | null;
  wooviDirectDonationUtmifyPlatform?: string | null;
  wooviDirectDonationProductLabel?: string | null;
  wooviDirectDonationProductCode?: string | null;
  wooviDirectDonationProductSuffix?: string | null;
  wooviDirectDonationTrackingLabel?: string | null;
  wooviDirectDonationUtmifyEnabled?: boolean;
  wooviDirectDonationCapiEnabled?: boolean;
  wooviDirectDonationPixelKey?: string | null;
  wooviPixKey?: string | null;
  wooviPixKeys?: string | null;
  recurringUtmifyTokenId?: number | null;
  recurringUtmifyPlatform?: string | null;
  recurringProductLabel?: string | null;
  recurringProductCode?: string | null;
  recurringProductSuffix?: string | null;
  recurringCapiEnabled?: boolean;
  recurringUtmifyEnabled?: boolean;
  recurringPixelKey?: string | null;
  donationRegionUs?: boolean;
  givewpFormId?: string | null;
  givewpMonthlyFormId?: string | null;
  donationThankYouUrl?: string | null;
  phone?: string | null;
  instagramHandle?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  email?: string | null;
  phoneUs?: string | null;
  phoneEs?: string | null;
  instagramHandleUs?: string | null;
  instagramHandleEs?: string | null;
  instagramUrlUs?: string | null;
  instagramUrlEs?: string | null;
  facebookUrlUs?: string | null;
  facebookUrlEs?: string | null;
  emailUs?: string | null;
  emailEs?: string | null;
  transfeeraPixKey?: string | null;
  transfeeraPixKeys?: string | null;
  showcaseGoal?: number | null;
  showcaseInitialRaised?: number | null;
  showcaseDailyRaisedMin?: number | null;
  showcaseDailyRaisedMax?: number | null;
  showcaseInitialSupporters?: number | null;
  showcaseDailySupportersMin?: number | null;
  showcaseDailySupportersMax?: number | null;
  kind?: string;
  infopagoAccount?: string;
  webhookProvider?: 'infopago' | 'woovi' | 'iugu';
  webhookSecret?: string | null;
  utmifyEnabled?: boolean;
  utmifyDashboardTimezone?: number;
  capiEnabled?: boolean;
  isActive?: boolean;
  /** [novo] */
  modules?: ProjectModules | null;
}

export type RecordsQueryParams = {
  page: number;
  pageSize: number;
  event?: string | null;
  search?: string | null;
  valueMin?: number | null;
  valueMax?: number | null;
  dataFrom?: string | null;
  dataTo?: string | null;
  paidFrom?: string | null;
  paidTo?: string | null;
  // Como o webhook casou o registro. 'unknown' = pago antes da coluna existir.
  matchSource?: 'lead_id' | 'first_name' | 'direct' | 'unknown' | null;
  // true = só com telefone; false = só sem telefone; ausente = todos.
  hasPhone?: boolean | null;
  // true = só registros com redirect preenchido (aba Campanha); ausente = todos.
  hasRedirect?: boolean | null;
  // true = só com page_url; false = só sem page_url (aba Automáticos, com
  // hasRedirect=false); ausente = todos.
  hasPageUrl?: boolean | null;
  // true = só registros com a taxa de cobertura de custos marcada; false = só
  // sem (NULL ou 0); ausente = todos.
  feeCovered?: boolean | null;
  campaignIn?: string[] | null;
  campaignIncludeNull?: boolean;
  causeIn?: string[] | null;
  causeIncludeNull?: boolean;
  gatewayIn?: string[] | null;
  gatewayIncludeNull?: boolean;
  slugIn?: string[] | null;
  slugIncludeNull?: boolean;
  domainIn?: string[] | null;
  domainIncludeNull?: boolean;
  // Filtros corretos por host (domínio) e primeiro segmento (slug).
  slugSegments?: string[] | null;
  domainHosts?: string[] | null;
  countryIn?: string[] | null;
  countryIncludeNull?: boolean;
  // Dimensão 'Chave Pix' (e-mail/UUID da chave que recebeu). includePixKeyFacet
  // = pedir a 8ª faceta ao backend — o painel só manda depois que o operador
  // abre o dropdown 'Chave Pix' pela 1ª vez (o JOIN com o arquivo de webhooks é
  // caro demais pra rodar junto das outras 7 facetas a cada troca de filtro).
  pixKeyIn?: string[] | null;
  pixKeyIncludeNull?: boolean;
  includePixKeyFacet?: boolean;
  // true = pedir o funil comportamental (funnelDropoff) ao backend. A query do
  // funil é a mais cara da consulta, então só mandamos quando a análise de
  // abandono está de fato ABERTA no painel — ausente/false, o backend devolve
  // funnelDropoff zerado sem rodar a query.
  includeFunnel?: boolean;
  // false = pular as facetas dos dropdowns (7 DISTINCTs no backend). O painel
  // manda SEMPRE false na listagem: as facetas chegam à parte pelo
  // queryFunnelRecordFacets, em paralelo, sem segurar a renderização da
  // tabela. Ausente = computa (backend antigo ignora o campo).
  includeFacets?: boolean;
  /** [novo, opcional] ver docs/backend/06-melhorias-registros.md */
  orderBy?: 'data' | 'paidAt' | 'amount' | null;
  orderDir?: 'asc' | 'desc' | null;
}

export type RecordsSummary = {
  icCount: number;
  icValue: number;
  paidCount: number;
  paidValue: number;
  // Subconjunto de paidCount: só pagos com lead_id gerado pelo FUNIL (veio de
  // um initiate_checkout de verdade) — exclui Pix direto, Pix direto Woovi,
  // parcela de Pix Automático e renovação GiveWP (lead_id sintético, nunca
  // tiveram initiate_checkout). Usado pra taxa de conversão do funil; NUNCA
  // pra revenue/ticket médio (esses usam paidCount/paidValue, tudo incluso).
  paidFunnelCount: number;
  // Moeda dominante dos registros filtrados — projetos estrangeiros somam em USD.
  currency: string;
  // Cotação para exibir o equivalente em R$ ao lado. null = já é BRL, ou a API
  // de câmbio não respondeu.
  brlRate: number | null;
}

export type FunnelDropoffSummary = {
  neverCopied: number;
  copiedStayed: number;
  leftPending: number;
  cameBackUnpaid: number;
  total: number;
}

export type PaidBreakdownSummary = {
  paidTotal: number;
  paidValueCents: number;
  directPixCount: number;
  directPixValueCents: number;
  feeCoveredCount: number;
  feeCoveredValueCents: number;
  recurringCount: number;
  recurringValueCents: number;
  /** Soma da taxa 'Cobrir custos' embutida nos pagos com feeCovered = true (R$ 4,99 fixo por pago). */
  feeValueCents: number;
}

export type RecordFacets = {
  events?: string[];
  campaigns?: string[];
  campaignHasNull?: boolean;
  causes?: string[];
  causeHasNull?: boolean;
  gateways?: string[];
  gatewayHasNull?: boolean;
  countries?: string[];
  countryHasNull?: boolean;
  // Valores já resolvidos (page_domain/page_slug, materializados no
  // backend) — o painel só exibe, sem derivar de page_url.
  domains?: string[];
  domainHasNull?: boolean;
  slugs?: string[];
  slugHasNull?: boolean;
  // Faceta 'Chave Pix' — só vem quando a consulta pediu (includePixKeyFacet) ou
  // há filtro de chave ativo. undefined = o painel não mexe no dropdown.
  pixKeys?: string[];
  pixKeyHasNull?: boolean;
}

export type DomainConfig = {
  domain: string;
  utmifyEnabled: boolean;
  utmifyTokenId: number | null;
  capiEnabled: boolean;
  pixelKey: string | null;
  utmifyPlatform: string | null;
  productLabel: string | null;
  productCode: string | null;
  productSuffix: string | null;
}

export type SlugConfig = {
  pageSlug: string;
  // Host (lower, sem www) do subdomínio a que esta config se aplica — '' =
  // 'qualquer domínio' (comportamento de sempre, uma config única pra slug
  // independente de por qual subdomínio a página foi servida). Suporta o
  // mesmo abrigo sendo servido por vários subdomínios (ex.: doe.* e doar.*).
  pageDomain: string;
  utmifyPlatform: string | null;
  utmifyEnabled: boolean;
  utmifyTokenId: number | null;
  capiEnabled: boolean;
  pixelKeys: string[];
  productLabel: string | null;
  productCode: string | null;
}

export type SendStatus = 'sent' | 'failed' | 'skipped' | 'already';

export type DispatchResult = {
  domain: string;
  utmify: SendStatus;
  capi: SendStatus;
};

export const EMPTY_FUNNEL_DROPOFF: FunnelDropoffSummary = {
  neverCopied: 0,
  copiedStayed: 0,
  leftPending: 0,
  cameBackUnpaid: 0,
  total: 0,
};

export const EMPTY_PAID_BREAKDOWN: PaidBreakdownSummary = {
  paidTotal: 0,
  paidValueCents: 0,
  directPixCount: 0,
  directPixValueCents: 0,
  feeCoveredCount: 0,
  feeCoveredValueCents: 0,
  recurringCount: 0,
  recurringValueCents: 0,
  feeValueCents: 0,
};

export type RecordsQueryResult = {
  total: number;
  summary: RecordsSummary;
  funnelDropoff?: FunnelDropoffSummary;
  paidBreakdown?: PaidBreakdownSummary;
  records: IshLunaRecord[];
} & RecordFacets;

/** [novo] POST /funnels/:slug/records/stats — ver docs/backend/04-endpoint-stats.md */
export type RecordsStatsParams = Omit<RecordsQueryParams, 'page' | 'pageSize'> & {
  bucket: 'hour' | 'day';
  groupBy?: 'campaign' | 'gateway' | 'domain' | 'slug' | null;
  limit?: number;
};

export type StatsPoint = {
  /** Início do bucket em hora de parede de SP: 'YYYY-MM-DD HH:00:00' ou 'YYYY-MM-DD'. */
  t: string;
  icCount: number;
  paidCount: number;
  /** Pagos com lead_id real (exclui Pix direto, parcelas e renovações) — base da conversão. */
  paidFunnelCount: number;
  paidValue: number;
};

export type StatsGroup = {
  key: string | null;
  icCount: number;
  paidCount: number;
  paidFunnelCount: number;
  paidValue: number;
};

export type RecordsStats = {
  bucket: 'hour' | 'day';
  currency: string;
  series: StatsPoint[];
  groups: StatsGroup[];
};
