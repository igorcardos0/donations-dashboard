import type { CheckoutInsights, CheckoutMethodStat, CheckoutPageStat } from '@core/models';
import { checkoutRows, checkoutSuggestions, methodRows } from './checkout-insights';

const page = (slug: string, checkouts: number, paid: number, history: [number, number] = [0, 0], methods: CheckoutMethodStat[] = []): CheckoutPageStat => ({
  domain: 'doe.kyle.org',
  slug,
  url: `https://doe.kyle.org/${slug}`,
  checkouts,
  paid,
  valueCents: paid * 2000,
  history: { checkouts: history[0], paid: history[1] },
  methods,
});
const method = (m: string, checkouts: number, paid: number, paidBy: CheckoutMethodStat['paidBy'] = []): CheckoutMethodStat => ({
  method: m,
  checkouts,
  paid,
  valueCents: paid * 2000,
  paidBy,
});
const ins = (pages: CheckoutPageStat[], benchmark: CheckoutInsights['benchmark'] = null): CheckoutInsights => ({ region: 'US', currency: 'USD', pages, benchmark });

describe('checkouts que mais convertem', () => {
  it('ordena por conversão, com os de pouco volume no fim', () => {
    const rows = checkoutRows(ins([page('a', 100, 30), page('b', 100, 50), page('c', 10, 9)]));
    expect(rows.map((r) => r.path)).toEqual(['/b', '/a', '/c']);
    expect(rows[2].lowSample).toBe(true);
    expect(rows[2].regionDelta).toBeNull();
  });

  it('sugere o melhor, a realocação e a queda contra o histórico', () => {
    const s = checkoutSuggestions(
      ins([page('forte', 100, 50, [300, 150]), page('fraca', 200, 40, [300, 120])], { projects: 5, pages: 20, median: 0.35, p75: 0.45, best: 0.6 }),
    );
    const text = s.map((x) => x.text).join(' | ');
    expect(s[0].tone).toBe('warning');
    expect(text).toContain('/fraca (doe.kyle.org) caiu de 40% para 20%');
    expect(text).toContain('/forte (doe.kyle.org) é o checkout que mais converte: 50%');
    expect(text).toContain('acima de 75% dos checkouts dos projetos dos EUA');
    expect(text).toContain('~60 doações a mais');
    expect(s.length).toBeLessThanOrEqual(4);
  });

  it('abaixo da mediana da região', () => {
    const s = checkoutSuggestions(ins([page('boa', 100, 40), page('media', 100, 35), page('ruim', 100, 20)], { projects: 3, pages: 10, median: 0.35, p75: 0.4, best: 0.5 }));
    expect(s.some((x) => x.text.includes('/ruim (doe.kyle.org) converte 20%, abaixo da mediana dos projetos dos EUA'))).toBe(true);
  });

  it('poucos dados: só o aviso; sem páginas: nada', () => {
    expect(checkoutSuggestions(ins([page('a', 10, 3)]))[0].text).toContain('poucos dados');
    expect(checkoutSuggestions(ins([]))).toEqual([]);
  });

  it('meios da página: o que mais converte primeiro, "sem meio" no fim, Stripe/PayPal nos pagos do cartão', () => {
    const rows = methodRows([
      method('cartao', 100, 40, [{ gateway: 'stripe_payment_element', paid: 30 }, { gateway: 'paypal', paid: 10 }]),
      method('sem_meio', 80, 0),
      method('pix_infopago', 300, 240),
      method('pix_automatico', 12, 6),
    ]);
    expect(rows.map((r) => r.label)).toEqual(['QR code Pix (InfoPago)', 'Cartão (GiveWP)', 'QR code Pix mensal (Pix Automático)', 'Sem meio escolhido']);
    expect(rows[0].best).toBe(true);
    expect(rows[1].paidBy).toBe('Stripe 30 · PayPal 10');
    expect(rows[2].lowSample).toBe(true);
  });

  it('sugere o meio que mais converte na página de maior volume', () => {
    const s = checkoutSuggestions(ins([page('adrielly', 400, 280, [0, 0], [method('pix_infopago', 300, 240), method('cartao', 100, 40)])]));
    expect(s.map((x) => x.text).join(' ')).toContain('Em /adrielly, QR code Pix (InfoPago) converte 80% e Cartão (GiveWP) 40%');
    expect(s.map((x) => x.text).join(' ')).toContain('~40 doações a mais');
  });
});
