import type { Confidence, MetricDimension, MetricRow, SegmentRow, UaMetrics } from '@core/models';

/**
 * Conversão por navegador/dispositivo — porta de metrics.service.ts e
 * ua-dimensions.ts do backend. Cada registro (lead) cai em um balde por
 * dimensão; a "base" é o tráfego real (sem registros sem user agent e sem bots).
 */

export const LOW_SAMPLE_RECORDS = 30;
export const FREE_FORM_LIMIT = 15;
export const MODEL_MIN_RECORDS = 20;
export const SEGMENT_MIN_RECORDS = 200;
const ANDROID_MODERN_MIN = 13;

export interface UaInput {
  ua: string | null;
  paid: boolean;
  cents: number;
  currency: string;
}

type Rule = [value: string, label: string, test: (ua: string) => boolean];

const has = (...needles: string[]) => (ua: string) => needles.some((n) => ua.includes(n));
const NO_UA: Rule = ['sem_ua', 'Sem user agent', (ua) => ua === ''];

const DEVICE: Rule[] = [
  NO_UA,
  ['bot', 'Bot / rastreador', has('bot', 'crawler', 'spider', 'headless', 'facebookexternalhit')],
  ['tablet', 'Tablet', (ua) => has('ipad', 'tablet')(ua) || (ua.includes('android') && !ua.includes('mobile'))],
  ['mobile', 'Celular', has('iphone', 'ipod', 'android', 'mobile')],
];
const OS: Rule[] = [
  NO_UA,
  ['ios', 'iOS', has('iphone', 'ipad', 'ipod')],
  ['android', 'Android', has('android')],
  ['windows', 'Windows', has('windows')],
  ['macos', 'macOS', has('mac os x', 'macintosh')],
  ['linux', 'Linux / ChromeOS', has('cros', 'linux', 'ubuntu')],
];
const BROWSER: Rule[] = [
  NO_UA,
  ['instagram', 'Instagram', has('instagram')],
  ['facebook', 'Facebook', has('fbav', 'fban', 'fb_iab', 'fbios', 'fbsv', 'fbmd')],
  ['tiktok', 'TikTok', has('tiktok', 'musical_ly', 'bytedance')],
  ['whatsapp', 'WhatsApp', has('whatsapp')],
  ['wechat', 'WeChat', has('micromessenger')],
  ['edge', 'Edge', has('edg/', 'edgios', 'edga/')],
  ['opera', 'Opera', has('opr/', 'opios', 'opera')],
  ['samsung', 'Samsung Internet', has('samsungbrowser')],
  ['firefox', 'Firefox', has('firefox', 'fxios')],
  ['chrome', 'Chrome', has('crios', 'chrome')],
  ['safari', 'Safari', has('safari')],
];
const CONTEXT: Rule[] = [
  NO_UA,
  [
    'in_app',
    'Webview de app (IG/FB/TikTok)',
    has('instagram', 'fbav', 'fban', 'fb_iab', 'fbios', 'fbsv', 'fbmd', 'tiktok', 'musical_ly', 'bytedance', 'micromessenger', 'whatsapp', 'line/', 'snapchat', 'pinterest'),
  ],
  ['webview_android', 'Webview Android', has('; wv)')],
  ['webview_ios', 'Webview iOS', (ua) => has('iphone', 'ipad')(ua) && !ua.includes('safari')],
];

const FALLBACK: Record<string, [string, string]> = {
  device: ['desktop', 'Computador'],
  os: ['outro', 'Outro'],
  browser: ['outro', 'Outro'],
  context: ['navegador', 'Navegador'],
};

const LABELS = new Map<string, string>([...DEVICE, ...OS, ...BROWSER, ...CONTEXT].map(([v, l]) => [v, l]));
LABELS.set('desktop', 'Computador');
LABELS.set('navegador', 'Navegador');
LABELS.set('outro', 'Outro');

function classify(rules: Rule[], dim: string, ua: string): string {
  return rules.find(([, , test]) => test(ua))?.[0] ?? FALLBACK[dim][0];
}

export function osVersionOf(ua: string): string {
  if (ua === '') return '';
  if (ua.includes('android')) return ua.match(/android [0-9]+/)?.[0] ?? '';
  if (has('iphone', 'ipad', 'ipod')(ua)) return (ua.match(/os [0-9]+/)?.[0] ?? '').replace('os ', 'ios ');
  return 'sem_versao';
}

export function modelOf(ua: string): string {
  if (ua === '') return '';
  if (ua.includes('build/')) {
    const before = ua.slice(0, ua.indexOf(' build/'));
    const afterSemi = before.split('; ').pop() ?? before;
    return (afterSemi.split('(').pop() ?? afterSemi).trim();
  }
  if (ua.includes('iphone')) return 'iphone';
  if (ua.includes('ipad')) return 'ipad';
  return 'sem_modelo';
}

export function labelFor(value: string): string {
  if (value === '__outros__') return 'Outros';
  if (value === '' || value === 'sem_ua') return 'Sem user agent';
  if (value === 'sem_versao') return 'Versão não declarada';
  if (value === 'sem_modelo') return 'Modelo não declarado';
  if (LABELS.has(value)) return LABELS.get(value)!;
  if (value.startsWith('android ')) return `Android ${value.slice(8)}`;
  if (value.startsWith('ios ')) return `iOS ${value.slice(4)}`;
  if (value === 'iphone') return 'iPhone';
  if (value === 'ipad') return 'iPad';
  return value.toUpperCase();
}

const isNoUa = (v: string) => v === 'sem_ua' || v === '';

export function classifyUa(raw: string | null) {
  const ua = (raw ?? '').toLowerCase();
  return {
    device: classify(DEVICE, 'device', ua),
    os: classify(OS, 'os', ua),
    browser: classify(BROWSER, 'browser', ua),
    context: classify(CONTEXT, 'context', ua),
    osVersion: osVersionOf(ua),
    model: modelOf(ua),
  };
}

export function originOf(c: ReturnType<typeof classifyUa>): string {
  if (c.device === 'desktop') return 'Computador';
  const byBrowser: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp' };
  if (byBrowser[c.browser]) return byBrowser[c.browser];
  if (c.context === 'in_app') return 'Outro app';
  const nav: Record<string, string> = { chrome: 'Chrome', safari: 'Safari', samsung: 'Samsung Internet', firefox: 'Firefox' };
  return nav[c.browser] ?? 'Outro navegador';
}

export function platformOf(c: ReturnType<typeof classifyUa>): string {
  if (c.device === 'desktop') return 'Computador';
  if (c.os === 'ios') return 'iOS';
  if (c.os === 'android') {
    const v = parseInt(c.osVersion.replace('android ', ''), 10);
    if (Number.isNaN(v)) return 'Android (versão ?)';
    return v >= ANDROID_MODERN_MIN ? 'Android 13+' : 'Android ≤12';
  }
  return 'Outro';
}

interface Bucket {
  records: number;
  paid: number;
  valueCents: number;
}
const bucket = (): Bucket => ({ records: 0, paid: 0, valueCents: 0 });
function add(map: Map<string, Bucket>, key: string, x: UaInput): void {
  const b = map.get(key) ?? bucket();
  b.records += 1;
  if (x.paid) {
    b.paid += 1;
    b.valueCents += x.cents;
  }
  map.set(key, b);
}

export function twoProportionZ(x1: number, n1: number, x2: number, n2: number): number {
  if (n1 <= 0 || n2 <= 0) return 0;
  const pooled = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  return se > 0 ? (x1 / n1 - x2 / n2) / se : 0;
}

export function confidenceOf(z: number): Confidence {
  const a = Math.abs(z);
  return a >= 2.58 ? 'alta' : a >= 1.96 ? 'media' : 'ruido';
}

const DIMENSIONS: { key: string; label: string; hint: string; free: boolean }[] = [
  {
    key: 'browser',
    label: 'Navegador',
    hint: 'Onde a página rodou — inclui os apps: Instagram/Facebook/TikTok abrem a página num navegador embutido (webview), e é neles que a conversão costuma cair.',
    free: false,
  },
  { key: 'device', label: 'Dispositivo', hint: 'Celular, tablet ou computador. É também onde ficam visíveis os registros sem user agent e os bots.', free: false },
  { key: 'os', label: 'Sistema', hint: 'iOS costuma converter e doar mais que Android; se não estiver acontecendo, o problema é a página no Android.', free: false },
  { key: 'osVersion', label: 'Versão do sistema', hint: 'Queda concentrada numa versão indica quebra de compatibilidade da página naquele navegador.', free: true },
  { key: 'model', label: 'Aparelho', hint: 'Modelo declarado no user agent. Útil para achar aparelho barato/tela pequena onde o formulário trava.', free: true },
];

export function computeUaMetrics(rows: UaInput[], funnel: { slug: string; name: string }): Omit<UaMetrics, 'generatedAt' | 'elapsedMs' | 'cached'> {
  const dims = new Map<string, Map<string, Bucket>>(DIMENSIONS.map((d) => [d.key, new Map()]));
  const segments = new Map<string, Bucket & { origin: string; platform: string }>();
  const total = bucket();
  let noUaRecords = 0;
  let noUaPaid = 0;
  let botRecords = 0;
  const currencies = new Map<string, number>();

  for (const x of rows) {
    const c = classifyUa(x.ua);
    currencies.set(x.currency, (currencies.get(x.currency) ?? 0) + 1);
    total.records += 1;
    if (x.paid) {
      total.paid += 1;
      total.valueCents += x.cents;
    }
    if (isNoUa(c.device)) {
      noUaRecords += 1;
      if (x.paid) noUaPaid += 1;
    }
    const bot = c.device === 'bot';
    if (bot) botRecords += 1;
    add(dims.get('device')!, c.device, x);
    if (bot) continue;
    add(dims.get('browser')!, c.browser, x);
    add(dims.get('os')!, c.os, x);
    add(dims.get('osVersion')!, c.osVersion, x);
    add(dims.get('model')!, c.model, x);
    if (!isNoUa(c.device)) {
      const origin = originOf(c);
      const platform = platformOf(c);
      const key = `${origin}|${platform}`;
      const s = segments.get(key) ?? { ...bucket(), origin, platform };
      s.records += 1;
      if (x.paid) {
        s.paid += 1;
        s.valueCents += x.cents;
      }
      segments.set(key, s);
    }
  }

  // Base: dispositivo sem "sem UA" e sem bot.
  const base = bucket();
  for (const [v, b] of dims.get('device')!) {
    if (isNoUa(v) || v === 'bot') continue;
    base.records += b.records;
    base.paid += b.paid;
    base.valueCents += b.valueCents;
  }
  const baseConversion = base.records ? base.paid / base.records : 0;
  const baseTicketCents = base.paid ? Math.round(base.valueCents / base.paid) : 0;

  const toRow = (value: string, b: Bucket): MetricRow => {
    const conversion = b.records ? b.paid / b.records : 0;
    const ticketCents = b.paid ? Math.round(b.valueCents / b.paid) : 0;
    const excluded = isNoUa(value) || value === 'bot';
    const gapPaid = excluded || conversion >= baseConversion ? 0 : b.records * (baseConversion - conversion);
    return {
      value,
      label: labelFor(value),
      records: b.records,
      paid: b.paid,
      conversion,
      share: base.records && !excluded ? b.records / base.records : 0,
      valueCents: b.valueCents,
      ticketCents,
      index: baseConversion && !excluded ? conversion / baseConversion : 0,
      potentialPaid: Math.round(gapPaid),
      potentialValueCents: Math.round(gapPaid * (baseTicketCents || ticketCents)),
      lowSample: !excluded && b.records < LOW_SAMPLE_RECORDS,
    };
  };

  const dimensions: MetricDimension[] = DIMENSIONS.map((d) => {
    let entries = [...dims.get(d.key)!.entries()].sort((a, b) => b[1].records - a[1].records);
    if (d.key === 'model') entries = entries.filter(([, b]) => b.records >= MODEL_MIN_RECORDS);
    let rowsOut = entries;
    if (d.free && entries.length > FREE_FORM_LIMIT) rowsOut = entries.slice(0, FREE_FORM_LIMIT);
    const out = rowsOut.map(([v, b]) => toRow(v, b));
    if (d.free) {
      // "Outros": total menos o que foi listado (no Aparelho inclui sem UA e bots, como no backend).
      const shown = rowsOut.reduce((acc, [, b]) => ({ records: acc.records + b.records, paid: acc.paid + b.paid, valueCents: acc.valueCents + b.valueCents }), bucket());
      const universe = d.key === 'model' ? total : [...dims.get(d.key)!.values()].reduce((acc, b) => ({ records: acc.records + b.records, paid: acc.paid + b.paid, valueCents: acc.valueCents + b.valueCents }), bucket());
      const rest = { records: universe.records - shown.records, paid: universe.paid - shown.paid, valueCents: universe.valueCents - shown.valueCents };
      if (rest.records > 0) out.push(toRow('__outros__', rest));
    }
    return { key: d.key, label: d.label, hint: d.hint, rows: out };
  });

  // Segmentos: cada lead em exatamente um (origem × plataforma).
  const listed: SegmentRow[] = [...segments.entries()]
    .filter(([, s]) => s.records >= SEGMENT_MIN_RECORDS)
    .map(([key, s]) => {
      const restRecords = base.records - s.records;
      const restPaid = base.paid - s.paid;
      const conversion = s.records ? s.paid / s.records : 0;
      const restConversion = restRecords ? restPaid / restRecords : 0;
      const delta = conversion - restConversion;
      const ticketCents = s.paid ? Math.round(s.valueCents / s.paid) : 0;
      const gainTicketCents = restPaid > 0 ? Math.round((base.valueCents - s.valueCents) / restPaid) : ticketCents;
      const z = twoProportionZ(s.paid, s.records, restPaid, restRecords);
      const se =
        s.records > 0 && restRecords > 0
          ? Math.sqrt((conversion * (1 - conversion)) / s.records + (restConversion * (1 - restConversion)) / restRecords)
          : 0;
      const gain = Math.max(0, -delta);
      return {
        key,
        label: s.origin === 'Computador' ? 'Computador' : `${s.origin} · ${s.platform}`,
        origin: s.origin,
        platform: s.platform,
        records: s.records,
        paid: s.paid,
        conversion,
        share: base.records ? s.records / base.records : 0,
        valueCents: s.valueCents,
        ticketCents,
        restConversion,
        delta,
        potentialPaid: Math.round(s.records * gain),
        potentialPaidLow: Math.round(s.records * Math.max(0, -delta - 1.96 * se)),
        potentialPaidHigh: Math.round(s.records * Math.max(0, -delta + 1.96 * se)),
        potentialValueCents: Math.round(s.records * gain * gainTicketCents),
        z,
        confidence: confidenceOf(z),
        peerLabel: null,
        peerConversion: 0,
        peerDelta: 0,
        peerPotentialPaid: 0,
        peerPotentialValueCents: 0,
        peerConfidence: 'ruido',
        peerAvailable: false,
        action: null,
      } satisfies SegmentRow;
    });

  for (const s of listed) {
    const peers = listed.filter((p) => p.platform === s.platform && p.key !== s.key);
    s.peerAvailable = peers.length > 0;
    const best = peers.sort((a, b) => b.conversion - a.conversion)[0];
    if (best && best.conversion > s.conversion) {
      const gap = best.conversion - s.conversion;
      s.peerLabel = best.label;
      s.peerConversion = best.conversion;
      s.peerDelta = -gap;
      s.peerPotentialPaid = Math.round(s.records * gap);
      s.peerPotentialValueCents = Math.round(s.records * gap * (best.ticketCents || s.ticketCents));
      s.peerConfidence = confidenceOf(twoProportionZ(s.paid, s.records, best.paid, best.records));
    }
    s.action = actionFor(s);
  }

  const ceiling = (s: SegmentRow) =>
    Math.max(s.confidence !== 'ruido' ? s.potentialPaid : 0, s.peerConfidence !== 'ruido' ? s.peerPotentialPaid : 0);
  listed.sort((a, b) => ceiling(b) - ceiling(a) || b.records - a.records);

  const currency = [...currencies.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'BRL';
  return {
    funnel,
    currency,
    overall: {
      records: total.records,
      paid: total.paid,
      conversion: total.records ? total.paid / total.records : 0,
      valueCents: total.valueCents,
      ticketCents: total.paid ? Math.round(total.valueCents / total.paid) : 0,
      baseRecords: base.records,
      basePaid: base.paid,
      baseConversion,
      noUaRecords,
      noUaPaid,
      botRecords,
      coverage: total.records ? (total.records - noUaRecords) / total.records : 0,
    },
    dimensions,
    segments: listed,
    segmentCoverage: base.records ? listed.reduce((acc, s) => acc + s.records, 0) / base.records : 0,
  };
}

function actionFor(s: SegmentRow): string | null {
  const losing = (s.confidence !== 'ruido' && s.potentialPaid > 0) || (s.peerConfidence !== 'ruido' && s.peerPotentialPaid > 0);
  if (!losing) return null;
  if (['Instagram', 'Facebook', 'TikTok', 'WhatsApp', 'Outro app'].includes(s.origin)) {
    return 'Pagamento dentro do app: priorizar o Pix copia-e-cola (webview bloqueia popup/deeplink) e testar o fluxo abrindo a página pelo próprio app.';
  }
  if (s.platform.startsWith('Android ≤')) {
    return 'Queda concentrada em Android antigo: testar a página numa versão ≤12 — costuma ser JS/CSS incompatível; aliviar a página.';
  }
  if (s.origin === 'Safari') return 'Testar o checkout num iPhone real no Safari: bloqueio de cookies/popup (ITP) é o suspeito de sempre.';
  if (s.origin === 'Samsung Internet') return 'Testar no Samsung Internet: o bloqueador de conteúdo padrão pode cortar script de pagamento.';
  if (s.origin === 'Computador') return 'Doador de desktop paga pelo celular: QR code grande e visível sem rolagem.';
  return 'Comparar a página neste navegador com o melhor da mesma plataforma e caçar a diferença (popup, cookie, velocidade).';
}
