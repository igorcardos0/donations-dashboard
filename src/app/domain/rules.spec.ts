import type { IshLunaRecord, PaidBreakdownSummary, RecordsSummary } from '@core/models';
import { amountToInput, parseAmount } from './amount';
import { campaignLabel, groupCampaigns } from './campaign-label';
import { buildCsv, csvNumber } from './csv';
import { formatWall, wallToInstant } from './dates';
import { averageTicket, checkoutConversion, composition, deltaPct } from './kpis';
import { formatMoney } from './money';
import { passwordIssues, passwordScore } from './password-rules';
import { maskPhone } from './phone';
import { resolveModules } from './project-modules';
import { gatewayLabel, isConfirmedPaid, isSent, pixKeyFromGateway } from './record-rules';

const summary = (p: Partial<RecordsSummary>): RecordsSummary => ({
  icCount: 0,
  icValue: 0,
  paidCount: 0,
  paidValue: 0,
  paidFunnelCount: 0,
  currency: 'BRL',
  brlRate: null,
  ...p,
});

describe('regras portadas do painel antigo', () => {
  it('campaignLabel corta no padrão "SIGLA nn"', () => {
    expect(campaignLabel('RESGATE LUNA CBO 12 | AD 03 | quente')).toBe('RESGATE LUNA CBO 12');
    expect(campaignLabel('ISH+14+-+publico+frio')).toBe('ISH 14');
    expect(campaignLabel('organico')).toBe('organico');
    expect(campaignLabel(null)).toBeNull();
    const groups = groupCampaigns(['X CBO 1 | AD 1', 'X CBO 1 | AD 2', 'Y ABO 2']);
    expect(groups.get('X CBO 1')).toEqual(['X CBO 1 | AD 1', 'X CBO 1 | AD 2']);
  });

  it('parseAmount aceita "1.234,56" e "30.00"', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('30.00')).toBe(30);
    expect(parseAmount('30')).toBe(30);
    expect(parseAmount('R$ 50,00')).toBe(50);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(amountToInput('54.99')).toBe('54,99');
  });

  it('maskPhone é progressiva e aceita +55', () => {
    expect(maskPhone('11')).toBe('(11');
    expect(maskPhone('1198765')).toBe('(11) 9876-5');
    expect(maskPhone('11987654321')).toBe('(11) 98765-4321');
    expect(maskPhone('5511987654321')).toBe('(11) 98765-4321');
  });

  it('conversão exclui Pix direto e parcelas (usa paidFunnelCount)', () => {
    expect(checkoutConversion(summary({ icCount: 75, paidFunnelCount: 25, paidCount: 40 }))).toBe(25);
    expect(checkoutConversion(summary({}))).toBeNull();
  });

  it('ticket médio desconta as taxas', () => {
    const b = { feeValueCents: 499 * 2 } as PaidBreakdownSummary;
    expect(averageTicket(summary({ paidCount: 2, paidValue: 109.98 }), b)).toBeCloseTo(50);
  });

  it('composição fecha 100% e nunca fica negativa', () => {
    const b: PaidBreakdownSummary = {
      paidTotal: 10,
      paidValueCents: 100_000,
      directPixCount: 2,
      directPixValueCents: 20_000,
      feeCoveredCount: 4,
      feeCoveredValueCents: 0,
      recurringCount: 1,
      recurringValueCents: 10_000,
      feeValueCents: 1996,
    };
    const [checkout, direct, recurring] = composition(b);
    expect(checkout.count).toBe(7);
    expect(checkout.pctValue + direct.pctValue + recurring.pctValue).toBeCloseTo(100);
  });

  it('delta percentual', () => {
    expect(deltaPct(110, 100)).toBeCloseTo(10);
    expect(deltaPct(1, 0)).toBeNull();
  });

  it('CSV usa ";" e escapa aspas', () => {
    expect(buildCsv(['a', 'b'], [['x;y', 'diz "oi"']])).toBe('a;b\r\n"x;y";"diz ""oi"""');
    expect(csvNumber(1234.5)).toBe('1234,5');
  });

  it('hora de parede é exibida sem conversão de fuso', () => {
    expect(formatWall('2026-09-22T14:30:00.000Z', 'datetime')).toBe('22/09/2026, 14:30');
    expect(wallToInstant('2026-09-22 14:30:00')).toBe(Date.UTC(2026, 8, 22, 17, 30));
  });

  it('dinheiro em pt-BR para BRL e USD', () => {
    expect(formatMoney(1234.5, 'BRL').replace(/\s/g, ' ')).toBe('R$ 1.234,50');
    expect(formatMoney(12, 'USD').replace(/\s/g, ' ')).toBe('US$ 12,00');
  });

  it('estado de pagamento e envio', () => {
    const r = { event: 'paid', amount: '50.00', utmifySentAt: null, capiSentAt: '2026-09-22T10:00:00.000Z' } as IshLunaRecord;
    expect(isConfirmedPaid(r)).toBe(true);
    expect(isSent(r)).toBe(true);
    expect(isConfirmedPaid({ ...r, event: 'initiate_checkout' })).toBe(false);
  });

  it('rótulos de meio de pagamento', () => {
    expect(gatewayLabel('infopago_pix_recurring_installment')).toBe('Pix Automático (parcela)');
    expect(gatewayLabel('PIX direto doar@x.org')).toBe('Pix direto · chave');
    expect(pixKeyFromGateway('PIX direto doar@x.org')).toBe('doar@x.org');
  });

  it('regras de senha', () => {
    expect(passwordIssues('abc')).toHaveLength(4);
    expect(passwordIssues('Demo@2026')).toEqual([]);
    expect(passwordScore('Demo@2026')).toBe(5);
  });

  it('módulos: fallback para o projeto "daniel"', () => {
    expect(resolveModules({ slug: 'daniel', modules: null }).recordViews).toBe('campaign_split');
    expect(resolveModules({ slug: 'outro', modules: null }).manualRecords).toBe(false);
    expect(resolveModules({ slug: 'outro', modules: { manualRecords: true, appAttribution: false, recordViews: 'standard', manualPaymentConfirmation: false } }).manualRecords).toBe(true);
  });
});
