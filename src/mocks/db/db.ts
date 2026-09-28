import type {
  AppRedirectRecord,
  DomainConfig,
  Funnel,
  IshLunaRecord,
  ManualField,
  ManualRecord,
  PanelNote,
  SlugConfig,
} from '@core/models';
import { addDays, parseWall, spWall, todaySp, wallToInstant, ymd } from '@domain/dates';
import { SEED_NOTES, SEED_PIXEL_ROUTES, SEED_UTMIFY_TOKENS, type MockPixelRoute, type MockUtmifyToken } from '../seed/integrations';
import { SEED_PROJECTS, SEED_SECRETS } from '../seed/projects';
import { SEED_USERS, type MockUser } from '../seed/users';
import { generateDay, type RecordSeed } from '../generator/records';
import { HISTORY_DAYS, PROFILES } from '../generator/profiles';
import { alnum, chance, hex, intBetween, pick, rngFor, weighted } from '../util';
import type { MockClarity } from '../engine/clarity';
import { type MockSentinel, seedSentinel } from '../engine/sentinel';
import { now } from './clock';
import { DEFAULT_SETTINGS, type MockSettings } from './settings';

const STORAGE_KEY = 'sosmock:v1';
const LIVE_LIMIT = 250;

export type RecordPatch = Partial<IshLunaRecord> & { deleted?: boolean };

/** Estado persistido (tudo o que o usuário pode alterar pelo painel). */
interface Persisted {
  version: 1;
  settings: MockSettings;
  users: MockUser[];
  funnels: Funnel[];
  secrets: Record<number, string>;
  utmifyTokens: MockUtmifyToken[];
  pixelRoutes: MockPixelRoute[];
  notes: PanelNote[];
  domainConfigs: Record<string, DomainConfig[]>;
  slugConfigs: Record<string, Record<string, SlugConfig[]>>;
  manualFields: Record<string, ManualField[]>;
  manualRecords: Record<string, ManualRecord[]>;
  appDeleted: Record<string, string[]>;
  recordPatches: Record<string, Record<string, RecordPatch>>;
  liveSeeds: Record<string, RecordSeed[]>;
  /** Integração Clarity por slug (sem o token: só a dica). */
  clarity: Record<string, MockClarity>;
  /** Sentinela: alertas e lançamentos em observação. */
  sentinel: MockSentinel;
  revokedBeforeSec: number | null;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function initialState(): Persisted {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    users: clone(SEED_USERS),
    funnels: clone(SEED_PROJECTS),
    secrets: { ...SEED_SECRETS },
    utmifyTokens: clone(SEED_UTMIFY_TOKENS),
    pixelRoutes: clone(SEED_PIXEL_ROUTES),
    notes: clone(SEED_NOTES),
    domainConfigs: seedDomainConfigs(),
    slugConfigs: seedSlugConfigs(),
    manualFields: seedManualFields(),
    manualRecords: seedManualRecords(),
    appDeleted: {},
    recordPatches: {},
    liveSeeds: {},
    clarity: seedClarity(),
    sentinel: seedSentinel(now()),
    revokedBeforeSec: null,
  };
}

/** Clarity ligado em dois projetos, com 14 dias de coletas (o do meio falhou, para a demo ter um buraco). */
function seedClarity(): Record<string, MockClarity> {
  const today = parseWall(todaySp(now()));
  const dates = Array.from({ length: 14 }, (_, i) => ymd(addDays(today, -i))).filter((_, i) => i !== 6);
  return {
    'patas-do-sol': { projectId: 'p4t4sd0s0l', tokenHint: 'x9Qa', isActive: true, dailyCallBudget: 10, calls: {}, dates },
    'lar-dos-bigodes': { projectId: 'b1g0d3slar', tokenHint: 'r2Lm', isActive: true, dailyCallBudget: 6, calls: {}, dates: dates.slice(0, 5) },
  };
}

function seedDomainConfigs(): Record<string, DomainConfig[]> {
  return {
    daniel: [
      {
        domain: 'daniel.example.org',
        utmifyEnabled: true,
        utmifyTokenId: 1,
        capiEnabled: true,
        pixelKey: 'DANIEL',
        utmifyPlatform: 'SOS Animal Help',
        productLabel: 'SOS Daniel',
        productCode: '01',
        productSuffix: 'Campanha',
      },
      {
        domain: 'ajuda.example.org',
        utmifyEnabled: true,
        utmifyTokenId: 1,
        capiEnabled: false,
        pixelKey: null,
        utmifyPlatform: 'SOS Animal Help',
        productLabel: 'SOS Daniel',
        productCode: '01',
        productSuffix: 'Ajuda',
      },
    ],
  };
}

function seedSlugConfigs(): Record<string, Record<string, SlugConfig[]>> {
  return {
    'patas-do-sol': {
      '': [
        {
          pageSlug: 'resgate-luna',
          pageDomain: '',
          utmifyPlatform: 'SOS Animal Help',
          utmifyEnabled: true,
          utmifyTokenId: 1,
          capiEnabled: true,
          pixelKeys: ['PATAS_DO_SOL'],
          productLabel: 'SOS Luna',
          productCode: '02',
        },
      ],
      doar: [
        {
          pageSlug: 'racao',
          pageDomain: 'doar',
          utmifyPlatform: null,
          utmifyEnabled: true,
          utmifyTokenId: null,
          capiEnabled: false,
          pixelKeys: [],
          productLabel: 'SOS Ração',
          productCode: null,
        },
      ],
    },
  };
}

function seedManualFields(): Record<string, ManualField[]> {
  return {
    daniel: [
      { id: 1, key: 'nome', label: 'Nome', type: 'text', position: 1, required: true },
      { id: 2, key: 'cnpj', label: 'CNPJ', type: 'cnpj', position: 2, required: false },
      { id: 3, key: 'whatsapp', label: 'WhatsApp', type: 'whatsapp', position: 3, required: false },
      { id: 4, key: 'valor', label: 'Valor', type: 'number', position: 4, required: true },
      { id: 5, key: 'recibo_enviado', label: 'Recibo enviado', type: 'boolean', position: 5, required: false },
    ],
  };
}

function seedManualRecords(): Record<string, ManualRecord[]> {
  const rng = rngFor('manual|daniel');
  const today = parseWall(todaySp(now()));
  const companies = ['Pet Shop Amigo Fiel', 'Clínica Vet Bem-Estar', 'Padaria São Jorge', 'Mercado Bom Preço', 'Construtora Horizonte'];
  const people = ['Carla Menezes', 'Roberto Lima', 'Juliana Prado', 'Fernando Alves', 'Patrícia Rocha', 'Marcos Tavares'];
  const out: ManualRecord[] = [];
  for (let i = 0; i < 46; i++) {
    const day = addDays(today, -intBetween(rng, 0, 44));
    const created = new Date(day.getTime() + intBetween(rng, 9, 19) * 3_600_000 + intBetween(rng, 0, 59) * 60_000);
    const company = chance(rng, 0.4);
    out.push({
      id: i + 1,
      createdAt: created.toISOString(),
      data: {
        nome: company ? pick(rng, companies) : pick(rng, people),
        cnpj: company ? `${intBetween(rng, 10, 99)}.${intBetween(rng, 100, 999)}.${intBetween(rng, 100, 999)}/0001-${intBetween(rng, 10, 99)}` : null,
        whatsapp: `(31) 9${intBetween(rng, 8000, 9999)}-${intBetween(rng, 1000, 9999)}`,
        valor: weighted(rng, [
          [50, 20],
          [100, 30],
          [200, 20],
          [500, 15],
          [1000, 10],
          [2500, 5],
        ] as const),
        recibo_enviado: chance(rng, 0.7),
      },
    });
  }
  return { daniel: out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Persisted;
      if (parsed.version === 1) {
        const base = initialState();
        return {
          ...base,
          ...parsed,
          settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
          // O interruptor (`sentinel.settings`) e o "O que vigiar" (`watch`, `globalWatch`) são novos:
          // estado gravado antes deles não tem as chaves.
          sentinel: { ...base.sentinel, ...parsed.sentinel, settings: { ...base.sentinel.settings, ...parsed.sentinel?.settings } },
        };
      }
    }
  } catch {
    // estado corrompido: volta ao seed
  }
  return initialState();
}

class MockDb {
  state: Persisted = load();
  private readonly dayCache = new Map<string, RecordSeed[]>();
  private readonly appCache = new Map<string, AppRedirectRecord[]>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();

  get settings(): MockSettings {
    return this.state.settings;
  }

  constructor() {
    // Gravação pendente não pode se perder num recarregar logo depois de salvar.
    globalThis.addEventListener?.('pagehide', () => this.flush());
  }

  save(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 300);
    this.listeners.forEach((l) => l());
  }

  private flush(): void {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // quota cheia: reduz os registros ao vivo e tenta de novo
      for (const slug of Object.keys(this.state.liveSeeds)) this.state.liveSeeds[slug] = this.state.liveSeeds[slug].slice(-60);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        /* desiste em silêncio */
      }
    }
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  reset(): void {
    this.state = initialState();
    this.dayCache.clear();
    this.appCache.clear();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    this.save();
  }

  updateSettings(patch: Partial<MockSettings>): void {
    this.state.settings = { ...this.state.settings, ...patch };
    this.save();
  }

  // ---------- Registros ----------

  /** Primeiro dia do histórico gerado. */
  historyStart(): string {
    return ymd(addDays(parseWall(todaySp(now())), -(HISTORY_DAYS - 1)));
  }

  private daySeeds(slug: string, day: string): RecordSeed[] {
    const key = `${slug}|${day}`;
    let seeds = this.dayCache.get(key);
    if (!seeds) {
      const profile = PROFILES[slug];
      seeds = profile ? generateDay(profile, day, todaySp(now())) : [];
      this.dayCache.set(key, seeds);
    }
    return seeds;
  }

  /**
   * Sementes do projeto cujo `createdAt` cai na janela (instantes, inclusivos),
   * já incluindo as criadas pelo simulador. Gera os dias sob demanda.
   */
  seedsInWindow(slug: string, fromMs: number | null, toMs: number | null): RecordSeed[] {
    const nowMs = now();
    const first = wallToInstant(this.historyStart());
    const from = Math.max(fromMs ?? first, first);
    const to = Math.min(toMs ?? nowMs, nowMs);
    if (from > to) return [];
    const out: RecordSeed[] = [];
    const startDay = parseWall(ymd(spWall(from)));
    const endDay = ymd(spWall(to));
    for (let d = startDay; ymd(d) <= endDay; d = addDays(d, 1)) {
      for (const s of this.daySeeds(slug, ymd(d))) {
        if (s.createdAt >= from && s.createdAt <= to) out.push(s);
      }
    }
    for (const s of this.state.liveSeeds[slug] ?? []) {
      if (s.createdAt >= from && s.createdAt <= to) out.push(s);
    }
    return out;
  }

  /** Localiza a semente de um lead (dias já gerados e, se preciso, todo o histórico). */
  findSeed(slug: string, leadId: string): RecordSeed | null {
    const live = (this.state.liveSeeds[slug] ?? []).find((s) => s.base.leadId === leadId);
    if (live) return live;
    for (const [key, seeds] of this.dayCache) {
      if (!key.startsWith(`${slug}|`)) continue;
      const hit = seeds.find((s) => s.base.leadId === leadId);
      if (hit) return hit;
    }
    return this.seedsInWindow(slug, null, null).find((s) => s.base.leadId === leadId) ?? null;
  }

  addLiveSeed(slug: string, seed: RecordSeed): void {
    const list = (this.state.liveSeeds[slug] ??= []);
    list.push(seed);
    if (list.length > LIVE_LIMIT) list.splice(0, list.length - LIVE_LIMIT);
    this.save();
  }

  patchesFor(slug: string): Record<string, RecordPatch> {
    return this.state.recordPatches[slug] ?? {};
  }

  patchRecord(slug: string, leadId: string, patch: RecordPatch): void {
    const map = (this.state.recordPatches[slug] ??= {});
    map[leadId] = { ...(map[leadId] ?? {}), ...patch };
    this.save();
  }

  // ---------- Atribuição do app (projeto com módulo) ----------

  appRedirects(slug: string): AppRedirectRecord[] {
    let list = this.appCache.get(slug);
    if (!list) {
      list = slug === 'daniel' ? generateAppRedirects(slug) : [];
      this.appCache.set(slug, list);
    }
    const deleted = new Set(this.state.appDeleted[slug] ?? []);
    const nowMs = now();
    return list.filter((r) => !deleted.has(r.cid) && wallToInstant(r.data) <= nowMs);
  }

  funnelBySlug(slug: string): Funnel | undefined {
    return this.state.funnels.find((f) => f.slug === slug);
  }
}

function generateAppRedirects(slug: string): AppRedirectRecord[] {
  const rng = rngFor(`app|${slug}`);
  const today = parseWall(todaySp(now()));
  const names = ['Beatriz Costa', 'Lucas Martins', 'Gabriela Souza', 'Rafael Oliveira', 'Mariana Lima', 'Pedro Santos', 'Larissa Ferreira'];
  const out: AppRedirectRecord[] = [];
  for (let d = 29; d >= 0; d--) {
    const day = addDays(today, -d);
    const n = intBetween(rng, 4, 12);
    for (let i = 0; i < n; i++) {
      const at = new Date(day.getTime() + intBetween(rng, 7, 23) * 3_600_000 + intBetween(rng, 0, 3599) * 1000);
      const platform = weighted(rng, [
        ['android', 55],
        ['ios', 38],
        ['desktop', 7],
      ] as const);
      const paid = chance(rng, 0.38);
      // Sorteio mantido só para não mudar a sequência determinística dos dados.
      if (paid) chance(rng, 0.25);
      const paidAt = paid ? new Date(at.getTime() + intBetween(rng, 60, 1800) * 1000) : null;
      const amount = weighted(rng, [
        [2000, 25],
        [3000, 25],
        [5000, 30],
        [10000, 20],
      ] as const);
      out.push({
        cid: `c_${hex(rng, 10)}`,
        funnelSlug: slug,
        event: paid ? 'paid' : 'redirect',
        platform,
        ip: `177.${intBetween(rng, 0, 255)}.${intBetween(rng, 0, 255)}.${intBetween(rng, 1, 254)}`,
        userAgent: platform === 'ios' ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)' : 'Mozilla/5.0 (Linux; Android 14)',
        tz: 'America/Sao_Paulo',
        lang: 'pt-BR',
        screen: platform === 'desktop' ? '1920x1080' : '390x844',
        storeUrl: platform === 'ios' ? 'https://apps.apple.com/br/app/sos-animal-help/id000000' : 'https://play.google.com/store/apps/details?id=org.sosanimalhelp',
        pageUrl: 'https://daniel.example.org/app',
        paidAt: paidAt ? paidAt.toISOString() : null,
        amountCents: paid ? amount : null,
        donorName: paid ? pick(rng, names) : null,
        donorEmail: null,
        txid: paid ? `DANIEL${alnum(rng, 18, true)}` : null,
        // O backend hoje casa só por IP + aparelho e grava sempre "fingerprint"/"low".
        matchType: paid ? 'fingerprint' : null,
        confidence: paid ? 'low' : null,
        data: at.toISOString(),
        updatedAt: (paidAt ?? at).toISOString(),
      });
    }
  }
  return out.sort((a, b) => b.data.localeCompare(a.data));
}

export const db = new MockDb();
