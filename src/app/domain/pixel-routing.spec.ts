import type { Funnel, PixelRoute } from '@core/models';
import { groupPixelRoutes, keywordHasLiteralTrap, pixelGroupUsage, simulateRouting, tokenUsage } from './pixel-routing';

let seq = 0;
const route = (p: Partial<PixelRoute>): PixelRoute => {
  seq += 1;
  return {
    id: seq,
    funnel: 'PATAS',
    matchValue: null,
    pixelId: '111',
    tokenPreview: '…aaaa',
    isActive: true,
    createdAt: `2026-01-01T00:00:${String(seq).padStart(2, '0')}Z`,
    updatedAt: '',
    ...p,
  };
};

describe('roteamento de pixels (igual ao CAPI)', () => {
  const routes = [
    route({ matchValue: 'LUNA', pixelId: '1' }),
    route({ matchValue: 'lu', pixelId: '2' }),
    route({ matchValue: null, pixelId: '3' }),
    route({ matchValue: 'CASTRA', pixelId: '4', isActive: false }),
    route({ funnel: 'OUTRO', pixelId: '9' }),
  ];

  it('primeira palavra-chave contida vence, sem diferenciar maiúsculas', () => {
    const r = simulateRouting(routes, 'patas', 'resgate luna cbo 12');
    expect(r.kind === 'match' && r.route.pixelId).toBe('1');
  });

  it('sem casar (ou utm vazio) vão todos os ativos, sem repetir', () => {
    const r = simulateRouting(routes, 'PATAS', 'castração');
    expect(r.kind === 'all' && r.pixels.map((p) => p.pixelId)).toEqual(['1', '2', '3']);
    expect(r.kind === 'all' && r.reason).toBe('no-match');
    const e = simulateRouting(routes, 'PATAS', '');
    expect(e.kind === 'all' && e.reason).toBe('empty');
  });

  it('rota inativa nunca casa; grupo sem rotas ativas cai no fallback', () => {
    expect(simulateRouting(routes, 'PATAS', 'CASTRA 01').kind).toBe('all');
    expect(simulateRouting(routes, 'NADA', 'x').kind).toBe('none');
  });

  it('agrupa por grupo e pixel; espaço/hífen é armadilha', () => {
    const g = groupPixelRoutes([route({ pixelId: '5', matchValue: 'A' }), route({ pixelId: '5', matchValue: 'B', tokenPreview: '…bbbb', isActive: false })]);
    expect(g[0].cards[0].routes.length).toBe(2);
    expect(g[0].cards[0].mixedToken).toBe(true);
    expect(g[0].cards[0].active).toBe('some');
    expect(keywordHasLiteralTrap('B4 C4')).toBe(true);
    expect(keywordHasLiteralTrap('B4')).toBe(false);
  });
});

describe('"Usado por"', () => {
  const f = (p: Partial<Funnel>) => ({ slug: 's', name: 'N', funnelKey: 'N', leadMatchPixelKey: null, ...p }) as Funnel;
  it('token por coluna do projeto', () => {
    const u = tokenUsage([f({ utmifyTokenId: 1, directDonationUtmifyTokenId: 1 }), f({ slug: 'b', utmifyTokenId: 2 })], 1);
    expect(u).toEqual([{ slug: 's', name: 'N', places: ['Padrão do projeto', 'Pix direto'] }]);
  });
  it('grupo de pixels: chave própria só quando o checkout não define outro', () => {
    expect(pixelGroupUsage([f({ funnelKey: 'PATAS' })], 'patas')[0].places).toEqual(['Chave própria do projeto']);
    expect(pixelGroupUsage([f({ funnelKey: 'PATAS', leadMatchPixelKey: 'LUNA' })], 'patas')).toEqual([]);
  });
});
