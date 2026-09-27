import type { CheckoutInsights, CheckoutPageStat } from '@core/models';
import { checkoutRows, checkoutSuggestions } from './checkout-insights';

const page = (slug: string, checkouts: number, paid: number, history: [number, number] = [0, 0]): CheckoutPageStat => ({
  domain: 'doe.kyle.org',
  slug,
  url: `https://doe.kyle.org/${slug}`,
  checkouts,
  paid,
  valueCents: paid * 2000,
  history: { checkouts: history[0], paid: history[1] },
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
});
