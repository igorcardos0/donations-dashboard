import type { FunnelEvent, IshLunaRecord, SendStatus } from '@core/models';

/** Regras e rótulos de registro (porta de records-table.tsx, com o glossário novo). */

export const RECURRING_GATEWAYS = ['infopago_pix_recurring', 'infopago_pix_recurring_installment'] as const;

export function isPaid(record: IshLunaRecord): boolean {
  return record.event === 'paid';
}

/**
 * Conferência "Marcar como pago" já feita (virou paid COM valor lançado).
 * Exige event=paid, não só o valor: um checkout pode nascer com valor escolhido.
 */
export function isConfirmedPaid(record: IshLunaRecord): boolean {
  return isPaid(record) && record.amount != null && Number(record.amount) > 0;
}

/** Já reportado à Utmify e/ou Meta. Depois disso valor e telefone ficam travados. */
export function isSent(record: IshLunaRecord): boolean {
  return Boolean(record.utmifySentAt || record.capiSentAt);
}

export function isDirectPix(record: Pick<IshLunaRecord, 'leadId'>): boolean {
  return record.leadId.startsWith('direct_');
}

export function isRecurring(record: Pick<IshLunaRecord, 'gateway'>): boolean {
  return RECURRING_GATEWAYS.includes((record.gateway ?? '') as (typeof RECURRING_GATEWAYS)[number]);
}

export type RecordStatus = { key: 'paid' | 'pending' | 'other'; label: string };

export function recordStatus(record: IshLunaRecord): RecordStatus {
  if (record.event === 'paid') return { key: 'paid', label: 'Pago' };
  if (record.event === 'initiate_checkout') return { key: 'pending', label: 'Pendente' };
  return { key: 'other', label: record.event };
}

export const EVENT_LABELS: Record<string, string> = {
  paid: 'Pago',
  initiate_checkout: 'Pendente (checkout iniciado)',
};

export function eventLabel(event: string): string {
  return EVENT_LABELS[event] ?? event;
}

/** Jornada do doador (funil comportamental do Pix). */
export const FUNNEL_EVENT_LABELS: Record<string, string> = {
  checkout_opened: 'Abriu o checkout',
  donation_type_selected: 'Escolheu o tipo de doação',
  amount_selected: 'Selecionou o valor',
  step_1_completed: 'Completou a etapa 1',
  donor_data_viewed: 'Viu os dados do doador',
  anonymous_selected: 'Marcou doação anônima',
  fee_selected: 'Mudou a taxa de custos',
  pix_generate_clicked: 'Clicou em Gerar Pix',
  pix_generated: 'Pix gerado',
  pix_copied: 'Copiou o código Pix',
  page_hidden: 'Saiu da página',
  page_visible: 'Voltou à página',
  payment_pending: 'Voltou sem pagar',
  payment_confirmed: 'Pagamento confirmado',
};

export function funnelEventLabel(event: string): string {
  return FUNNEL_EVENT_LABELS[event] ?? event;
}

export function lastFunnelEvent(record: IshLunaRecord): FunnelEvent | null {
  const events = record.funnelEvents;
  return events && events.length > 0 ? events[events.length - 1] : null;
}

/** "Como identificamos o pagamento" (antes "Origem do match"). */
export const MATCH_SOURCE_OPTIONS: { value: 'lead_id' | 'first_name' | 'direct' | 'unknown'; label: string; hint: string }[] = [
  { value: 'lead_id', label: 'Pelo checkout', hint: 'O pagamento trouxe o ID do lead do QR gerado no site.' },
  { value: 'first_name', label: 'Pelo nome (estimado)', hint: 'O ID não foi encontrado; casamos pelo primeiro nome.' },
  { value: 'direct', label: 'Pix direto', hint: 'Pagamento na chave Pix, sem passar pelo checkout.' },
  { value: 'unknown', label: 'Não registrado', hint: 'Pago antes de o sistema registrar a origem.' },
];

export function matchSourceLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return MATCH_SOURCE_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

/** Rótulo amigável do meio de pagamento; o valor cru fica no tooltip. */
export function gatewayLabel(raw: string | null | undefined): string {
  if (!raw) return '—';
  const v = raw.toLowerCase();
  if (v === 'infopago_pix_recurring') return 'Pix Automático (assinatura)';
  if (v === 'infopago_pix_recurring_installment') return 'Pix Automático (parcela)';
  if (v.startsWith('pix direto')) return 'Pix direto · chave';
  if (v.includes('givewp') && v.includes('recurring')) return 'Cartão recorrente (GiveWP)';
  if (v.includes('givewp')) return 'Cartão (GiveWP)';
  if (v.includes('woovi')) return 'Pix (Woovi)';
  if (v.includes('iugu')) return 'Iugu';
  if (v.includes('infopago')) return 'Pix (InfoPago)';
  if (v.includes('transfeera')) return 'Pix (Transfeera)';
  return raw;
}

/** Chave Pix de um gateway "PIX direto <chave>". */
export function pixKeyFromGateway(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.match(/^PIX direto\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

export function sendStatusLabel(status: SendStatus): string {
  switch (status) {
    case 'sent':
      return 'enviado';
    case 'already':
      return 'já tinha sido enviado';
    case 'failed':
      return 'falhou';
    default:
      return 'não configurado';
  }
}

export function donorName(record: Pick<IshLunaRecord, 'firstName' | 'lastName'>): string {
  const name = [record.firstName, record.lastName].filter(Boolean).join(' ').trim();
  return name || 'Doador sem nome';
}

/** "Maria S." — para feeds públicos na tela. */
export function donorShortName(record: Pick<IshLunaRecord, 'firstName' | 'lastName'>): string {
  const first = record.firstName?.trim();
  if (!first) return 'Doador anônimo';
  const last = record.lastName?.trim();
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

/** Domínio e página (primeiro segmento) de page_url. */
export function pageParts(pageUrl: string | null | undefined): { domain: string | null; slug: string | null } {
  if (!pageUrl) return { domain: null, slug: null };
  try {
    const url = new URL(pageUrl);
    const seg = url.pathname.split('/').filter(Boolean)[0] ?? null;
    return { domain: url.hostname, slug: seg };
  } catch {
    return { domain: null, slug: null };
  }
}
