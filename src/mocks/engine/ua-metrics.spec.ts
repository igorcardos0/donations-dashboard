import { classifyUa, computeUaMetrics, confidenceOf, labelFor, originOf, platformOf, twoProportionZ, type UaInput } from './ua-metrics';

const IG_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 Chrome/139 Mobile Safari/537.36 Instagram 389';
const CHROME_OLD = 'Mozilla/5.0 (Linux; Android 11; SM-A105M) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36';
const CHROME_NEW = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 Chrome/139.0.0.0 Mobile Safari/537.36';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1';
const BOT = 'facebookexternalhit/1.1';

function many(ua: string | null, n: number, paid: number): UaInput[] {
  return Array.from({ length: n }, (_, i) => ({ ua, paid: i < paid, cents: 5000, currency: 'BRL' }));
}

describe('métricas por user agent (porta do backend)', () => {
  it('classifica dimensões, origem e plataforma', () => {
    const ig = classifyUa(IG_ANDROID);
    expect(ig).toMatchObject({ device: 'mobile', os: 'android', browser: 'instagram', context: 'in_app', osVersion: 'android 14', model: 'sm-a546e' });
    expect(originOf(ig)).toBe('Instagram');
    expect(platformOf(ig)).toBe('Android 13+');
    expect(platformOf(classifyUa(CHROME_OLD))).toBe('Android ≤12');
    expect(classifyUa(BOT).device).toBe('bot');
    expect(classifyUa(null).device).toBe('sem_ua');
    expect(labelFor('ios 18')).toBe('iOS 18');
    expect(labelFor('sm-a105m')).toBe('SM-A105M');
  });

  it('z e confiança', () => {
    expect(twoProportionZ(10, 100, 10, 100)).toBe(0);
    expect(confidenceOf(3)).toBe('alta');
    expect(confidenceOf(-2)).toBe('media');
    expect(confidenceOf(1)).toBe('ruido');
  });

  it('base sem bots e sem UA; segmento perdedor ganha ação e recuperável', () => {
    const rows = [
      ...many(CHROME_NEW, 1000, 250),
      ...many(CHROME_OLD, 400, 40),
      ...many(SAFARI, 600, 150),
      ...many(BOT, 50, 0),
      ...many(null, 100, 60),
    ];
    const m = computeUaMetrics(rows, { slug: 'x', name: 'X' });
    expect(m.overall.baseRecords).toBe(2000);
    expect(m.overall.basePaid).toBe(440);
    expect(m.overall.noUaRecords).toBe(100);
    expect(m.overall.botRecords).toBe(50);
    expect(m.overall.coverage).toBeCloseTo(2050 / 2150);
    // Bot aparece só em Dispositivo.
    expect(m.dimensions.find((d) => d.key === 'browser')!.rows.some((r) => r.value === 'bot')).toBe(false);
    expect(m.dimensions.find((d) => d.key === 'device')!.rows.some((r) => r.value === 'bot')).toBe(true);

    const old = m.segments.find((s) => s.platform === 'Android ≤12')!;
    expect(old.label).toBe('Chrome · Android ≤12');
    expect(old.confidence).toBe('alta');
    expect(old.action).toMatch(/Android antigo/);
    expect(old.potentialPaid).toBeGreaterThan(0);
    expect(m.segments[0].key).toBe(old.key);
    expect(m.segmentCoverage).toBe(1);
  });
});
