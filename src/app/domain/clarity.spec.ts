import type { ClarityGroupRow, ClarityKpis } from '@core/models';
import { clarityDigest, clarityHeatmapsUrl, deviceLabel, dimensionLabel, errorPct, formatSeconds, friction, frictionLegend, pagePath, splitPageUrl } from './clarity';

const stat = (sessions: number | null, sessionsPct: number | null = null) => ({ events: null, sessions, sessionsPct });

const row = (labels: Record<string, string>, sessions: number, ragePct: number): ClarityGroupRow => ({
  key: Object.values(labels).join(' | '),
  labels,
  sessions,
  dead: stat(sessions * 0.1, 10),
  rage: stat((sessions * ragePct) / 100, ragePct),
  quickback: stat(0, 0),
  scriptError: stat(0, 0),
  errorClick: stat(0, 0),
  scrollDepth: 51.26,
  engagementTime: 40.6,
});

const kpis = (ragePct: number): ClarityKpis => ({
  sessions: 1000,
  botSessions: 12,
  users: 800,
  pagesPerSession: 1.73,
  scrollDepth: 55.55,
  engagementTime: 61.4,
  dead: stat(100, 10),
  rage: stat(ragePct * 10, ragePct),
  quickback: stat(50, 5),
  scriptError: stat(10, 1),
  errorClick: stat(5, 0.5),
  excessiveScroll: stat(40, 4),
});

describe('Clarity no painel', () => {
  it('links do Clarity', () => {
    expect(clarityHeatmapsUrl('abc123')).toBe('https://clarity.microsoft.com/projects/view/abc123/heatmaps');
  });

  it('atrito por limites', () => {
    expect(friction(6, 'rage')).toBe('alta');
    expect(friction(3, 'rage')).toBe('media');
    expect(friction(1, 'rage')).toBe('baixa');
    expect(friction(null, 'dead')).toBe('sem-dado');
  });

  it('erros = JS + cliques em erro sobre as sessões, com teto de 100%', () => {
    expect(errorPct({ sessions: 200, scriptError: stat(10), errorClick: stat(6) })).toBe(8);
    expect(errorPct({ sessions: 10, scriptError: stat(9), errorClick: stat(9) })).toBe(100);
    expect(errorPct({ sessions: 0, scriptError: stat(1), errorClick: stat(1) })).toBeNull();
  });

  it('formatos', () => {
    expect(formatSeconds(42.4)).toBe('42 s');
    expect(formatSeconds(65)).toBe('1 min 05 s');
    expect(pagePath('https://doe.site.org/luna?utm_source=x')).toBe('doe.site.org/luna');
    expect(splitPageUrl('https://doe.site.org/luna')).toEqual({ path: '/luna', host: 'doe.site.org' });
    expect(splitPageUrl('não é url')).toEqual({ path: 'não é url', host: '' });
    expect(deviceLabel('Mobile')).toBe('Celular');
    expect(deviceLabel('PC')).toBe('Computador');
  });

  it('rótulos dos recortes e legenda do atrito', () => {
    expect(dimensionLabel('Source|Medium|Campaign')).toBe('origens do tráfego');
    expect(dimensionLabel('URL')).toBe('páginas');
    expect(dimensionLabel('OS')).toBe('OS');
    expect(frictionLegend()).toContain('raiva 5%');
  });

  it('resumo para IA: arredondado, com a coleta anterior e sem campos crus', () => {
    const d = clarityDigest({
      slug: 'patas-do-sol',
      snapshotDate: '2026-09-24',
      kpis: kpis(3.14159),
      devices: [row({ Device: 'Mobile' }, 760, 4.44)],
      sources: Array.from({ length: 25 }, (_, i) => row({ Source: `s${i}`, Medium: 'paid', Campaign: 'x' }, 10, 1)),
      pages: [row({ URL: 'https://doe.org/doar' }, 300, 7.77)],
      truncated: ['URL'],
      previous: { snapshotDate: '2026-09-23', kpis: kpis(1) },
    });
    expect(d.totais?.pctSessoesCom.raiva).toBe(3.1);
    expect(d.totais?.paginasPorSessao).toBe(1.7);
    expect(d.totais?.tempoAtivoMedioSeg).toBe(61);
    expect(d.coletaAnterior?.coleta).toBe('2026-09-23');
    expect(d.dispositivos[0]).toMatchObject({ Device: 'Mobile', sessoes: 760, rolagemMediaPct: 51.3, tempoAtivoMedioSeg: 41 });
    expect(d.paginas[0].pctSessoesCom.raiva).toBe(7.8);
    expect(d.origens).toHaveLength(20);
    expect(d.observacoes.join(' ')).toContain('URL');
    expect(JSON.stringify(d)).not.toContain('"key"');
  });
});
