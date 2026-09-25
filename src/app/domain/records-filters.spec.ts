import { DEFAULT_MODULES } from './project-modules';
import {
  DEFAULT_FILTERS,
  NONE,
  type ParamReader,
  buildQueryParams,
  filtersFromParams,
  filtersToParams,
  patchFilters,
} from './records-filters';

function reader(params: Record<string, string | string[] | null>): ParamReader {
  return {
    get: (k) => {
      const v = params[k];
      return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
    },
    getAll: (k) => {
      const v = params[k];
      return Array.isArray(v) ? v : v == null ? [] : [v];
    },
  };
}

const ctx = { nowMs: Date.UTC(2026, 8, 23, 17, 30), projectUtmifyOffset: -3, modules: DEFAULT_MODULES, campaignRaw: [] };

describe('filtros de Doações', () => {
  it('ida e volta pela URL sem poluir com valores padrão', () => {
    const f = { ...DEFAULT_FILTERS, period: 'last7' as const, campaigns: ['X CBO 1', NONE], phone: 'com' as const, page: 3 };
    const params = filtersToParams(f);
    expect(params['p']).toBe('last7');
    expect(params['q']).toBeNull();
    expect(params['camp']).toEqual(['X CBO 1', NONE]);
    expect(filtersFromParams(reader(params))).toEqual(f);
  });

  it('ignora valores inválidos na URL', () => {
    const f = filtersFromParams(reader({ p: 'amanha', vis: 'xyz', tel: 'talvez', pg: '-2', de: '2026-13-99x' }));
    expect(f.period).toBe('today');
    expect(f.view).toBeNull();
    expect(f.phone).toBeNull();
    expect(f.page).toBe(1);
    expect(f.from).toBeNull();
  });

  it('mudar filtro volta para a página 1', () => {
    expect(patchFilters({ ...DEFAULT_FILTERS, page: 4 }, { search: 'ana' }).page).toBe(1);
    expect(patchFilters({ ...DEFAULT_FILTERS, page: 4 }, { page: 5 }).page).toBe(5);
  });

  it('"(Sem X)" vira *IncludeNull; página e domínio usam slugSegments/domainHosts', () => {
    const p = buildQueryParams({ ...DEFAULT_FILTERS, slugs: ['resgate', NONE], domains: ['doe.x.org'], gateways: [NONE] }, ctx);
    expect(p.slugSegments).toEqual(['resgate']);
    expect(p.slugIncludeNull).toBe(true);
    expect(p.domainHosts).toEqual(['doe.x.org']);
    expect(p.gatewayIn).toBeUndefined();
    expect(p.gatewayIncludeNull).toBe(true);
    expect(p.dataFrom).toBe('2026-09-23');
  });

  it('a visão trava o que precisa (Recorrentes sobrescreve o meio escolhido)', () => {
    const p = buildQueryParams({ ...DEFAULT_FILTERS, view: 'recorrentes', gateways: ['woovi'] }, ctx);
    expect(p.gatewayIn).toEqual(['infopago_pix_recurring', 'infopago_pix_recurring_installment']);
  });

  it('dia no fuso da Utmify desloca a janela', () => {
    const p = buildQueryParams({ ...DEFAULT_FILTERS }, { ...ctx, projectUtmifyOffset: -7 });
    expect(p.dataFrom).toBe('2026-09-23 04:00:00');
    expect(p.dataTo).toBe('2026-09-24 03:59:59');
    const sp = buildQueryParams({ ...DEFAULT_FILTERS, dayTz: 'sp' }, { ...ctx, projectUtmifyOffset: -7 });
    expect(sp.dataFrom).toBe('2026-09-23');
  });
});
