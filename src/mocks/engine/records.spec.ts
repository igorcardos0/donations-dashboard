import type { IshLunaRecord } from '@core/models';
import type { RecordSeed } from '../generator/records';
import { applyFilters, breakdown, dropoff, facets, summarize, type Row } from './records';

function row(r: Partial<IshLunaRecord>, seed: Partial<RecordSeed> = {}): Row {
  const base = {
    leadId: Math.random().toString(16).slice(2),
    event: 'initiate_checkout',
    amount: '50.00',
    amountCents: 5000,
    currency: 'BRL',
    gateway: 'infopago',
    utmCampaign: null,
    cause: null,
    country: 'BR',
    phone: null,
    feeCovered: null,
    funnelEvents: null,
    matchSource: null,
    ...r,
  } as IshLunaRecord;
  return {
    r: base,
    seed: { createdAt: 0, synthetic: false, domain: null, pageSlug: null, pixKey: null, ...seed } as RecordSeed,
    valueNum: base.amountCents != null ? base.amountCents / 100 : null,
  };
}

describe('engine do backend simulado', () => {
  const rows = [
    row({ event: 'paid', utmCampaign: 'A CBO 1', gateway: 'woovi', matchSource: 'lead_id', feeCovered: true, amountCents: 5499 }),
    row({ event: 'paid', utmCampaign: 'B CBO 2', matchSource: 'lead_id' }),
    row({ event: 'paid', leadId: 'direct_E1', gateway: 'PIX direto doar@x.org', matchSource: 'direct' }, { synthetic: true, pixKey: 'doar@x.org' }),
    row({ event: 'paid', gateway: 'infopago_pix_recurring_installment' }, { synthetic: true }),
    row({ utmCampaign: 'A CBO 1', phone: '11999990000' }),
  ];

  it('facetas aplicam todos os filtros menos o próprio', () => {
    const f = facets(rows, { campaignIn: ['A CBO 1'], gatewayIn: ['woovi'] });
    // Campanhas: ignora o filtro de campanha, mas aplica o de gateway → só a do Woovi.
    expect(f.campaigns).toEqual(['A CBO 1']);
    // Gateways: ignora o filtro de gateway, aplica o de campanha.
    expect(f.gateways).toEqual(['infopago', 'woovi']);
  });

  it('includeNull sozinho filtra só os vazios', () => {
    expect(applyFilters(rows, { campaignIncludeNull: true })).toHaveLength(2);
    expect(applyFilters(rows, { campaignIn: ['A CBO 1'], campaignIncludeNull: true })).toHaveLength(4);
  });

  it('resumo separa pagos pelo checkout dos sintéticos', () => {
    const s = summarize(rows);
    expect(s.paidCount).toBe(4);
    expect(s.paidFunnelCount).toBe(2);
    expect(s.icCount).toBe(1);
    expect(s.paidValue).toBeCloseTo(54.99 + 50 * 3);
  });

  it('composição: Pix direto, recorrência e taxa (R$ 4,99 por doação)', () => {
    const b = breakdown(rows);
    expect(b.paidTotal).toBe(4);
    expect(b.directPixCount).toBe(1);
    expect(b.recurringCount).toBe(1);
    expect(b.feeCoveredCount).toBe(1);
    expect(b.feeValueCents).toBe(499);
  });

  it('onde o Pix parou conta o estágio mais avançado', () => {
    const ev = (...names: string[]) => names.map((event) => ({ event, ts: '2026-09-23T10:00:00.000Z', extra: null }));
    const d = dropoff([
      row({ funnelEvents: ev('pix_generated') }),
      row({ funnelEvents: ev('pix_generated', 'pix_copied') }),
      row({ funnelEvents: ev('pix_generated', 'pix_copied', 'page_hidden') }),
      row({ funnelEvents: ev('pix_generated', 'pix_copied', 'page_hidden', 'page_visible', 'payment_pending') }),
      row({ event: 'paid', funnelEvents: ev('pix_generated', 'payment_confirmed') }),
      row({ funnelEvents: ev('checkout_opened') }),
    ]);
    expect(d).toEqual({ neverCopied: 1, copiedStayed: 1, leftPending: 1, cameBackUnpaid: 1, total: 4 });
  });

  it('busca por nome, ID e dígitos do telefone', () => {
    expect(applyFilters(rows, { search: '99990' })).toHaveLength(1);
    expect(applyFilters(rows, { search: 'direct_e1' })).toHaveLength(1);
  });

  it('matchSource "unknown" = pago sem origem registrada', () => {
    expect(applyFilters(rows, { matchSource: 'unknown' })).toHaveLength(1);
  });
});
