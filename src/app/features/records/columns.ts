import type { IshLunaRecord } from '@core/models';
import { campaignLabel } from '@domain/campaign-label';
import { type CsvCell, csvNumber } from '@domain/csv';
import { formatInstantSp, formatWall } from '@domain/dates';
import { formatMoney, recordValue } from '@domain/money';
import { maskPhone } from '@domain/phone';
import {
  donorName,
  eventLabel,
  funnelEventLabel,
  gatewayLabel,
  lastFunnelEvent,
  matchSourceLabel,
  pageParts,
} from '@domain/record-rules';

export type ColumnGroup = 'essencial' | 'doador' | 'marketing' | 'tecnico';
export type ColumnPreset = 'essencial' | 'marketing' | 'tecnico';

export interface RecordColumn {
  id: string;
  label: string;
  group: ColumnGroup;
  size: number;
  minSize?: number;
  align?: 'right';
  /** Coluna fixa (seleção/ações): não entra no gerenciador. */
  fixed?: boolean;
  /** Valor no CSV. */
  csv: (r: IshLunaRecord) => CsvCell;
  /** Texto simples na célula (colunas sem template próprio). */
  text?: (r: IshLunaRecord) => string;
  /** Monoespaçado (IDs, IPs...). */
  mono?: boolean;
}

const t = (v: string | number | null | undefined) => (v == null || v === '' ? '—' : String(v));
const wall = (v: string | null) => formatWall(v, 'datetime');

/**
 * Todas as colunas de um registro. O painel antigo tinha 38 colunas soltas; aqui
 * elas se agrupam e três presets mostram só o que importa para cada tarefa.
 */
export const COLUMNS: RecordColumn[] = [
  { id: 'select', label: 'Selecionar', group: 'essencial', size: 44, minSize: 44, fixed: true, csv: () => '' },
  { id: 'data', label: 'Data', group: 'essencial', size: 108, csv: (r) => wall(r.data) },
  { id: 'status', label: 'Status', group: 'essencial', size: 104, csv: (r) => eventLabel(r.event) },
  { id: 'doador', label: 'Doador', group: 'essencial', size: 200, csv: (r) => donorName(r) },
  { id: 'telefone', label: 'Telefone', group: 'essencial', size: 146, csv: (r) => maskPhone(r.phone), text: (r) => maskPhone(r.phone) || '—' },
  { id: 'valor', label: 'Valor', group: 'essencial', size: 124, align: 'right', csv: (r) => csvNumber(recordValue(r)) },
  { id: 'meio', label: 'Meio de pagamento', group: 'essencial', size: 160, csv: (r) => gatewayLabel(r.gateway) },
  { id: 'campanha', label: 'Campanha', group: 'essencial', size: 170, csv: (r) => campaignLabel(r.utmCampaign) ?? '' },
  { id: 'pagina', label: 'Página', group: 'marketing', size: 170, csv: (r) => pageLabel(r) },
  { id: 'jornada', label: 'Jornada', group: 'marketing', size: 170, csv: (r) => journeyLabel(r) },
  { id: 'envios', label: 'Envios', group: 'essencial', size: 88, csv: (r) => sendsLabel(r) },
  // Doador
  { id: 'firstName', label: 'Nome', group: 'doador', size: 130, csv: (r) => r.firstName, text: (r) => t(r.firstName) },
  { id: 'lastName', label: 'Sobrenome', group: 'doador', size: 140, csv: (r) => r.lastName, text: (r) => t(r.lastName) },
  { id: 'email', label: 'E-mail', group: 'doador', size: 220, csv: (r) => r.email, text: (r) => t(r.email) },
  { id: 'cause', label: 'Causa', group: 'doador', size: 180, csv: (r) => r.cause, text: (r) => t(r.cause) },
  { id: 'message', label: 'Mensagem', group: 'doador', size: 220, csv: (r) => r.message, text: (r) => t(r.message) },
  { id: 'feeCovered', label: 'Taxa coberta', group: 'doador', size: 110, csv: (r) => feeLabel(r), text: (r) => feeLabel(r) },
  { id: 'city', label: 'Cidade', group: 'doador', size: 140, csv: (r) => r.city, text: (r) => t(r.city) },
  { id: 'state', label: 'Estado', group: 'doador', size: 80, csv: (r) => r.state, text: (r) => t(r.state) },
  { id: 'zip', label: 'CEP', group: 'doador', size: 110, csv: (r) => r.zip, text: (r) => t(r.zip) },
  { id: 'country', label: 'País', group: 'doador', size: 80, csv: (r) => r.country, text: (r) => t(r.country) },
  // Marketing
  { id: 'utmSource', label: 'utm_source', group: 'marketing', size: 120, csv: (r) => r.utmSource, text: (r) => t(r.utmSource), mono: true },
  { id: 'utmMedium', label: 'utm_medium', group: 'marketing', size: 120, csv: (r) => r.utmMedium, text: (r) => t(r.utmMedium), mono: true },
  { id: 'utmCampaign', label: 'utm_campaign (completo)', group: 'marketing', size: 280, csv: (r) => r.utmCampaign, text: (r) => t(r.utmCampaign) },
  { id: 'utmContent', label: 'utm_content', group: 'marketing', size: 120, csv: (r) => r.utmContent, text: (r) => t(r.utmContent), mono: true },
  { id: 'utmTerm', label: 'utm_term', group: 'marketing', size: 150, csv: (r) => r.utmTerm, text: (r) => t(r.utmTerm), mono: true },
  { id: 'pageUrl', label: 'Endereço da página', group: 'marketing', size: 260, csv: (r) => r.pageUrl, text: (r) => t(r.pageUrl) },
  { id: 'redirect', label: 'Redirecionamento', group: 'marketing', size: 220, csv: (r) => r.redirect, text: (r) => t(r.redirect) },
  { id: 'fbclid', label: 'fbclid', group: 'marketing', size: 180, csv: (r) => r.fbclid, text: (r) => t(r.fbclid), mono: true },
  { id: 'fbc', label: 'fbc', group: 'marketing', size: 200, csv: (r) => r.fbc, text: (r) => t(r.fbc), mono: true },
  { id: 'fbp', label: 'fbp', group: 'marketing', size: 200, csv: (r) => r.fbp, text: (r) => t(r.fbp), mono: true },
  // Técnico
  { id: 'leadId', label: 'ID do lead', group: 'tecnico', size: 170, csv: (r) => r.leadId, mono: true },
  { id: 'integrationId', label: 'ID da integração', group: 'tecnico', size: 200, csv: (r) => r.integrationId, text: (r) => t(r.integrationId), mono: true },
  { id: 'matchSource', label: 'Como identificamos', group: 'tecnico', size: 170, csv: (r) => matchSourceLabel(r.matchSource), text: (r) => matchSourceLabel(r.matchSource) },
  { id: 'gatewayRaw', label: 'Gateway (valor cru)', group: 'tecnico', size: 220, csv: (r) => r.gateway, text: (r) => t(r.gateway), mono: true },
  { id: 'paidAt', label: 'Pago em', group: 'tecnico', size: 130, csv: (r) => (r.paidAt ? wall(r.paidAt) : ''), text: (r) => (r.paidAt ? wall(r.paidAt) : '—') },
  { id: 'utmifySentAt', label: 'Utmify enviado em', group: 'tecnico', size: 150, csv: (r) => (r.utmifySentAt ? wall(r.utmifySentAt) : ''), text: (r) => (r.utmifySentAt ? wall(r.utmifySentAt) : '—') },
  { id: 'capiSentAt', label: 'Meta enviado em', group: 'tecnico', size: 150, csv: (r) => (r.capiSentAt ? wall(r.capiSentAt) : ''), text: (r) => (r.capiSentAt ? wall(r.capiSentAt) : '—') },
  { id: 'amountCents', label: 'Valor em centavos', group: 'tecnico', size: 130, align: 'right', csv: (r) => r.amountCents, text: (r) => t(r.amountCents), mono: true },
  { id: 'currency', label: 'Moeda', group: 'tecnico', size: 80, csv: (r) => r.currency, text: (r) => t(r.currency) },
  { id: 'eventTime', label: 'Event time (UTC)', group: 'tecnico', size: 170, csv: (r) => r.eventTime, text: (r) => (r.eventTime ? formatInstantSp(new Date(r.eventTime * 1000).toISOString()) : '—') },
  { id: 'ip', label: 'IP', group: 'tecnico', size: 130, csv: (r) => r.ip, text: (r) => t(r.ip), mono: true },
  { id: 'userAgent', label: 'Navegador (user agent)', group: 'tecnico', size: 280, csv: (r) => r.userAgent, text: (r) => t(r.userAgent) },
  { id: 'updatedAt', label: 'Atualizado em', group: 'tecnico', size: 130, csv: (r) => wall(r.updatedAt), text: (r) => wall(r.updatedAt) },
  { id: 'acoes', label: 'Ações', group: 'essencial', size: 44, minSize: 44, fixed: true, csv: () => '' },
];

export const COLUMN_BY_ID = new Map(COLUMNS.map((c) => [c.id, c]));

export const GROUP_LABELS: Record<ColumnGroup, string> = {
  essencial: 'Essencial',
  doador: 'Doador',
  marketing: 'Marketing (UTM e Meta)',
  tecnico: 'Técnico',
};

const ESSENTIAL = ['data', 'status', 'doador', 'telefone', 'valor', 'meio', 'campanha', 'envios'];

export const PRESETS: Record<ColumnPreset, { label: string; hint: string; columns: string[] }> = {
  essencial: { label: 'Essencial', hint: 'O dia a dia: quem doou, quanto, por onde', columns: ESSENTIAL },
  marketing: {
    label: 'Marketing',
    hint: 'Campanhas, UTMs e identificadores da Meta',
    columns: ['data', 'status', 'doador', 'valor', 'campanha', 'utmSource', 'utmMedium', 'utmContent', 'pagina', 'jornada', 'envios'],
  },
  tecnico: {
    label: 'Técnico',
    hint: 'Conferência de integração e suporte',
    columns: ['data', 'status', 'leadId', 'integrationId', 'matchSource', 'gatewayRaw', 'valor', 'paidAt', 'utmifySentAt', 'capiSentAt', 'ip', 'userAgent', 'updatedAt'],
  },
};

/** Todas as colunas do registro têm lugar na tabela (checagem em tempo de compilação). */
export const RECORD_FIELD_COVERAGE = {
  leadId: 'leadId',
  event: 'status',
  cause: 'cause',
  message: 'message',
  firstName: 'firstName',
  lastName: 'lastName',
  email: 'email',
  phone: 'telefone',
  amount: 'valor',
  amountCents: 'amountCents',
  currency: 'currency',
  gateway: 'gatewayRaw',
  country: 'country',
  ip: 'ip',
  eventTime: 'eventTime',
  pageUrl: 'pageUrl',
  userAgent: 'userAgent',
  fbc: 'fbc',
  fbp: 'fbp',
  fbclid: 'fbclid',
  utmSource: 'utmSource',
  utmMedium: 'utmMedium',
  utmCampaign: 'utmCampaign',
  utmTerm: 'utmTerm',
  utmContent: 'utmContent',
  redirect: 'redirect',
  zip: 'zip',
  city: 'city',
  state: 'state',
  data: 'data',
  matchSource: 'matchSource',
  paidAt: 'paidAt',
  utmifySentAt: 'utmifySentAt',
  capiSentAt: 'capiSentAt',
  updatedAt: 'updatedAt',
  integrationId: 'integrationId',
  funnelEvents: 'jornada',
  feeCovered: 'feeCovered',
  // Mesmos instantes de data/paidAt, em UTC real: exibidos nas colunas deles.
  dataUtc: 'data',
  paidAtUtc: 'paidAt',
} as const satisfies Record<keyof IshLunaRecord, string>;

export function pageLabel(r: IshLunaRecord): string {
  const { domain, slug } = pageParts(r.pageUrl);
  if (!domain) return '';
  return slug ? `${domain}/${slug}` : domain;
}

export function journeyLabel(r: IshLunaRecord): string {
  const last = lastFunnelEvent(r);
  return last ? funnelEventLabel(last.event) : '';
}

export function sendsLabel(r: IshLunaRecord): string {
  if (r.event !== 'paid') return '';
  return `Utmify: ${r.utmifySentAt ? 'enviado' : 'pendente'} · Meta: ${r.capiSentAt ? 'enviado' : 'pendente'}`;
}

export function feeLabel(r: IshLunaRecord): string {
  return r.feeCovered == null ? '—' : r.feeCovered ? 'Sim' : 'Não';
}

export function moneyOf(r: IshLunaRecord): string {
  const v = recordValue(r);
  return v == null ? '—' : formatMoney(v, r.currency);
}
