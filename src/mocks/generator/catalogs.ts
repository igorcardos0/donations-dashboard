/** Catálogos usados pelo gerador de registros. */

export interface UaEntry {
  key: string;
  ua: string;
  browser: string;
  os: string;
  device: 'Celular' | 'Desktop' | 'Tablet';
  inApp: 'Instagram' | 'Facebook' | null;
  bot: boolean;
  weight: number;
  /** Multiplicador sobre a conversão base do projeto. */
  conv: number;
}

export const UA_CATALOG: UaEntry[] = [
  {
    key: 'ig-ios',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 389.0.0.28.109 (iPhone15,3; iOS 18_5; pt_BR; pt-BR)',
    browser: 'Instagram (in-app)',
    os: 'iOS',
    device: 'Celular',
    inApp: 'Instagram',
    bot: false,
    weight: 30,
    conv: 1.05,
  },
  {
    key: 'ig-android',
    ua: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/139.0.7258.94 Mobile Safari/537.36 Instagram 389.0.0.49.87 Android',
    browser: 'Instagram (in-app)',
    os: 'Android',
    device: 'Celular',
    inApp: 'Instagram',
    bot: false,
    weight: 18,
    conv: 0.88,
  },
  {
    key: 'fb-android',
    ua: 'Mozilla/5.0 (Linux; Android 13; moto g54 5G Build/T1TD33.75; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/139.0.7258.94 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/521.0.0.44.108;]',
    browser: 'Facebook (in-app)',
    os: 'Android',
    device: 'Celular',
    inApp: 'Facebook',
    bot: false,
    weight: 12,
    conv: 0.58,
  },
  {
    key: 'fb-ios',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/521.0.0.38.107;FBBV/735012345;FBDV/iPhone14,7;FBMD/iPhone;FBSN/iOS;FBSV/18.4;FBSS/3;FBCR/;FBID/phone;FBLC/pt_BR;FBOP/5]',
    browser: 'Facebook (in-app)',
    os: 'iOS',
    device: 'Celular',
    inApp: 'Facebook',
    bot: false,
    weight: 8,
    conv: 0.95,
  },
  {
    key: 'chrome-android',
    ua: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
    browser: 'Chrome',
    os: 'Android',
    device: 'Celular',
    inApp: null,
    bot: false,
    weight: 12,
    conv: 1.12,
  },
  {
    key: 'safari-ios',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
    browser: 'Safari',
    os: 'iOS',
    device: 'Celular',
    inApp: null,
    bot: false,
    weight: 10,
    conv: 1.22,
  },
  {
    key: 'chrome-android-old',
    ua: 'Mozilla/5.0 (Linux; Android 11; SM-A105M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    browser: 'Chrome',
    os: 'Android',
    device: 'Celular',
    inApp: null,
    bot: false,
    weight: 4,
    // Página pesada em aparelho antigo: o caso que a Análise deve apontar.
    conv: 0.62,
  },
  {
    key: 'samsung',
    ua: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
    browser: 'Samsung Internet',
    os: 'Android',
    device: 'Celular',
    inApp: null,
    bot: false,
    weight: 3,
    conv: 0.92,
  },
  {
    key: 'chrome-windows',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36',
    browser: 'Chrome',
    os: 'Windows',
    device: 'Desktop',
    inApp: null,
    bot: false,
    weight: 4,
    conv: 1.15,
  },
  {
    key: 'safari-mac',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
    browser: 'Safari',
    os: 'macOS',
    device: 'Desktop',
    inApp: null,
    bot: false,
    weight: 1,
    conv: 1.25,
  },
  {
    key: 'bot',
    ua: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    browser: 'Robô',
    os: 'Desconhecido',
    device: 'Desktop',
    inApp: null,
    bot: true,
    weight: 2,
    conv: 0,
  },
];

export const UA_BY_KEY = new Map(UA_CATALOG.map((u) => [u.key, u]));

/** Peso por hora do dia (0–23), com picos no almoço e às 20–22h. */
export const HOUR_WEIGHTS = [
  0.3, 0.2, 0.15, 0.1, 0.1, 0.15, 0.3, 0.6, 0.9, 1.0, 1.1, 1.3, 1.6, 1.4, 1.1, 1.0, 1.0, 1.1, 1.3, 1.6, 2.0, 2.2, 1.9, 1.0,
] as const;

export const BRL_AMOUNTS: [number, number][] = [
  [20, 18],
  [30, 20],
  [50, 26],
  [100, 16],
  [150, 6],
  [200, 6],
  [500, 2],
];

export const USD_AMOUNTS: [number, number][] = [
  [10, 20],
  [25, 30],
  [50, 25],
  [100, 15],
  [250, 5],
];

export const DONOR_MESSAGES = [
  'Força, Luna! 💛',
  'Que ela se recupere logo.',
  'Doação em memória do meu Thor.',
  'Parabéns pelo trabalho lindo de vocês.',
  'Pouquinho, mas de coração.',
  'Vamos juntos nessa!',
];

export const EMAIL_DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com.br', 'icloud.com', 'uol.com.br'];

export const DDDS = ['11', '11', '11', '21', '21', '31', '41', '51', '61', '71', '81', '85', '19', '27', '48'];

export const FEE_BRL = 4.99;
