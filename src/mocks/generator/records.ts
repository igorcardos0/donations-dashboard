import { faker as fakerBR } from '@faker-js/faker/locale/pt_BR';
import { faker as fakerUS } from '@faker-js/faker/locale/en_US';
import type { FunnelEvent, IshLunaRecord } from '@core/models';
import { addDays, parseWall, spWall, wallToInstant, ymd } from '@domain/dates';
import { alnum, chance, hashString, hex, intBetween, pick, rngFor, weighted, type Rng } from '../util';
import {
  BRL_AMOUNTS,
  DDDS,
  DONOR_MESSAGES,
  EMAIL_DOMAINS,
  FEE_BRL,
  HOUR_WEIGHTS,
  UA_CATALOG,
  USD_AMOUNTS,
  type UaEntry,
} from './catalogs';
import type { PageDef, Profile } from './profiles';

/**
 * Semente de um registro: o estado FINAL (já pago, se for pagar) mais os instantes
 * de cada transição. `materialize()` devolve o registro como ele está "agora" —
 * assim um checkout de hoje aparece como pendente e vira pago sozinho quando o
 * relógio passa do `paidAt`.
 */
export interface RecordSeed {
  base: IshLunaRecord;
  createdAt: number;
  paidAt: number | null;
  utmifyAt: number | null;
  capiAt: number | null;
  journey: { event: string; at: number; extra: Record<string, unknown> | null }[] | null;
  synthetic: boolean;
  domain: string | null;
  pageSlug: string | null;
  pixKey: string | null;
  ua: string | null;
}

/** Linha materializada, com os derivados que o engine usa nos filtros. */
export interface Row {
  r: IshLunaRecord;
  seed: RecordSeed;
}

const toWall = (instant: number) => spWall(instant).toISOString();

function slugName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

function fakerFor(profile: Profile) {
  return profile.locale === 'us' ? fakerUS : fakerBR;
}

function hourOffsetMs(rng: Rng, weights: readonly number[] = HOUR_WEIGHTS): number {
  const hour = weighted(
    rng,
    weights.map((w, h) => [h, w] as const),
  );
  return hour * 3_600_000 + Math.floor(rng() * 3_600_000);
}

function amountFor(rng: Rng, profile: Profile): number {
  const table = profile.currency === 'USD' ? USD_AMOUNTS : BRL_AMOUNTS;
  if (chance(rng, 0.1)) {
    const free = profile.currency === 'USD' ? intBetween(rng, 5, 180) : intBetween(rng, 15, 400);
    return free;
  }
  return weighted(rng, table);
}

function buildCampaign(rng: Rng, profile: Profile): { campaign: string; content: string; term: string } {
  const base = weighted(
    rng,
    profile.campaigns.map((c) => [c.base, c.weight] as const),
  );
  const ad = `AD ${String(intBetween(rng, 1, 6)).padStart(2, '0')}`;
  const audience = pick(rng, ['quente', 'frio', 'lookalike', 'engajamento']);
  return { campaign: `${base} | ${ad} | ${audience}`, content: ad, term: `publico-${audience}` };
}

function buildJourney(
  rng: Rng,
  createdAt: number,
  paidAt: number | null,
  amount: number,
  feeCovered: boolean | null,
  monthly: boolean,
): RecordSeed['journey'] {
  const ev: NonNullable<RecordSeed['journey']> = [];
  let t = createdAt - intBetween(rng, 45, 200) * 1000;
  const push = (event: string, extra: Record<string, unknown> | null = null) => ev.push({ event, at: t, extra });
  push('checkout_opened');
  t += intBetween(rng, 4, 15) * 1000;
  push('donation_type_selected', { type: monthly ? 'mensal' : 'unica' });
  t += intBetween(rng, 4, 20) * 1000;
  push('amount_selected', { amount });
  t += intBetween(rng, 5, 25) * 1000;
  push('step_1_completed');
  t += intBetween(rng, 3, 10) * 1000;
  push('donor_data_viewed');
  if (chance(rng, 0.08)) {
    t += intBetween(rng, 2, 6) * 1000;
    push('anonymous_selected');
  }
  if (feeCovered != null && chance(rng, 0.5)) {
    t += intBetween(rng, 2, 8) * 1000;
    push('fee_selected', { covered: feeCovered });
  }
  t = Math.min(t + intBetween(rng, 2, 8) * 1000, createdAt - 1500);
  push('pix_generate_clicked');
  t = createdAt;
  push('pix_generated');

  if (paidAt != null) {
    t = Math.min(createdAt + intBetween(rng, 4, 30) * 1000, paidAt - 2000);
    if (chance(rng, 0.95)) push('pix_copied');
    if (chance(rng, 0.8)) {
      t = Math.min(t + intBetween(rng, 2, 10) * 1000, paidAt - 1500);
      push('page_hidden');
      if (chance(rng, 0.6)) {
        t = paidAt - intBetween(rng, 1, 5) * 1000;
        push('page_visible');
      }
    }
    t = paidAt;
    push('payment_confirmed');
    return ev;
  }

  const outcome = weighted(rng, [
    ['neverCopied', 35],
    ['copiedStayed', 20],
    ['leftPending', 30],
    ['cameBackUnpaid', 15],
  ] as const);
  if (outcome === 'neverCopied') return ev;
  t += intBetween(rng, 4, 30) * 1000;
  push('pix_copied');
  if (outcome === 'copiedStayed') return ev;
  t += intBetween(rng, 2, 12) * 1000;
  push('page_hidden');
  if (outcome === 'leftPending') return ev;
  t += intBetween(rng, 30, 600) * 1000;
  push('page_visible');
  t += intBetween(rng, 2, 10) * 1000;
  push('payment_pending');
  return ev;
}

interface CheckoutOptions {
  forcePaid?: boolean;
  paidDelayMs?: number;
  journeyCutoff?: number;
}

export function makeCheckoutSeed(profile: Profile, rng: Rng, createdAt: number, opts: CheckoutOptions = {}): RecordSeed {
  const fk = fakerFor(profile);
  const ua: UaEntry = weighted(
    rng,
    UA_CATALOG.map((u) => [u, u.weight] as const),
  );
  const noPage = profile.noPageShare > 0 && chance(rng, profile.noPageShare);
  let page: PageDef | null = noPage
    ? null
    : weighted(
        rng,
        profile.pages.map((p) => [p, p.weight] as const),
      );
  const monthly = !!profile.monthlyGateway && chance(rng, profile.monthlyShare);
  if (monthly && page) page = profile.pages.find((p) => /mensal|monthly/.test(p.slug)) ?? page;

  const hasCampaign = !!page && !chance(rng, 0.07);
  const camp = hasCampaign ? buildCampaign(rng, profile) : null;
  const source = camp ? weighted(rng, [['ig', 46], ['fb', 40], ['an', 4], ['msg', 10]] as const) : null;

  const firstName = fk.person.firstName();
  const lastName = fk.person.lastName();
  const hasEmail = chance(rng, 0.78);
  const email = hasEmail
    ? `${slugName(firstName)}.${slugName(lastName)}${chance(rng, 0.4) ? intBetween(rng, 1, 99) : ''}@${pick(rng, EMAIL_DOMAINS)}`
    : null;
  const phone =
    profile.locale === 'us'
      ? chance(rng, 0.6)
        ? `+1${intBetween(rng, 201, 989)}${intBetween(rng, 2000000, 9999999)}`
        : null
      : chance(rng, 0.82)
        ? `${pick(rng, DDDS)}9${intBetween(rng, 10000000, 99999999)}`
        : null;

  const feeCovered = profile.currency === 'BRL' && page ? (chance(rng, 0.1) ? null : chance(rng, 0.42)) : null;
  let amount = amountFor(rng, profile);
  if (feeCovered) amount = Math.round((amount + FEE_BRL) * 100) / 100;

  const paid =
    opts.forcePaid ??
    (!ua.bot && chance(rng, Math.min(0.95, profile.conversion * ua.conv * (monthly ? 0.85 : 1))));
  const delay = opts.paidDelayMs ?? Math.min(40 * 60_000, 20_000 + Math.floor(-Math.log(1 - rng()) * 180_000));
  const paidAt = paid ? createdAt + delay : null;
  const firstNameMatch = paid && chance(rng, profile.firstNameShare);
  const sent = paid && chance(rng, profile.sentShare);
  const sendAt = paidAt != null ? paidAt + intBetween(rng, 3, 8) * 1000 : null;

  const location = profile.locale === 'us' ? fakerUS.location : fakerBR.location;
  const url = page ? `https://${page.domain}/${page.slug}` : null;
  const leadId = hex(rng, 16);
  const gateway = monthly ? profile.monthlyGateway! : profile.gateway;

  const base: IshLunaRecord = {
    leadId,
    event: paid ? 'paid' : 'initiate_checkout',
    cause: page?.cause && !chance(rng, 0.15) ? page.cause : null,
    message: chance(rng, 0.07) ? pick(rng, DONOR_MESSAGES) : null,
    firstName,
    lastName,
    email,
    phone,
    amount: amount.toFixed(2),
    amountCents: Math.round(amount * 100),
    currency: profile.currency,
    gateway,
    country: profile.country,
    ip: ua.bot ? '31.13.103.7' : fk.internet.ipv4(),
    eventTime: Math.floor(createdAt / 1000),
    pageUrl: url,
    userAgent: ua.ua,
    fbc: source && source !== 'msg' ? `fb.1.${createdAt - intBetween(rng, 60, 900) * 1000}.IwAR${alnum(rng, 22)}` : null,
    fbp: source ? `fb.1.${createdAt - intBetween(rng, 86_400, 8_640_000) * 1000}.${intBetween(rng, 100000000, 999999999)}` : null,
    fbclid: source && source !== 'msg' ? `IwAR${alnum(rng, 30)}` : null,
    utmSource: source,
    utmMedium: camp ? 'paid' : null,
    utmCampaign: camp?.campaign ?? null,
    utmTerm: camp?.term ?? null,
    utmContent: camp?.content ?? null,
    redirect: page && chance(rng, 0.35) ? `https://${page.domain}/obrigado` : null,
    zip: profile.locale === 'us' ? location.zipCode('#####') : location.zipCode('#####-###'),
    city: location.city(),
    state: location.state({ abbreviated: true }),
    data: toWall(createdAt),
    matchSource: paid ? (firstNameMatch ? 'first_name' : 'lead_id') : null,
    paidAt: paidAt != null ? toWall(paidAt) : null,
    utmifySentAt: sent && sendAt ? toWall(sendAt) : null,
    capiSentAt: sent && sendAt && !ua.bot ? toWall(sendAt + 900) : null,
    updatedAt: toWall(sendAt ?? paidAt ?? createdAt),
    integrationId: `${profile.txidPrefix}${alnum(rng, 20, true)}`,
    funnelEvents: null,
    feeCovered,
  };

  const journey =
    profile.journey && page && (opts.journeyCutoff == null || createdAt >= opts.journeyCutoff)
      ? buildJourney(rng, createdAt, paidAt, amount, feeCovered, monthly)
      : null;

  return {
    base,
    createdAt,
    paidAt,
    utmifyAt: sent && sendAt ? sendAt : null,
    capiAt: sent && sendAt && !ua.bot ? sendAt + 900 : null,
    journey,
    synthetic: false,
    domain: page?.domain ?? null,
    pageSlug: page?.slug ?? null,
    pixKey: null,
    ua: ua.key,
  };
}

/** Pix na chave estática, sem checkout: nasce pago, lead_id sintético "direct_…". */
export function makeDirectSeed(profile: Profile, rng: Rng, at: number): RecordSeed {
  const fk = fakerFor(profile);
  const key = pick(rng, profile.directPixKeys);
  const amount = amountFor(rng, profile);
  const txid = `E${intBetween(rng, 10000000, 99999999)}${ymd(spWall(at)).replace(/-/g, '')}${alnum(rng, 11, true)}`;
  const sent = chance(rng, profile.sentShare);
  const sendAt = at + intBetween(rng, 3, 8) * 1000;
  const base: IshLunaRecord = {
    leadId: `direct_${txid}`,
    event: 'paid',
    cause: null,
    message: null,
    firstName: fk.person.firstName(),
    lastName: fk.person.lastName(),
    email: null,
    phone: null,
    amount: amount.toFixed(2),
    amountCents: Math.round(amount * 100),
    currency: profile.currency,
    gateway: `PIX direto ${key}`,
    country: profile.country,
    ip: null,
    eventTime: Math.floor(at / 1000),
    pageUrl: null,
    userAgent: null,
    fbc: null,
    fbp: null,
    fbclid: null,
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    utmTerm: null,
    utmContent: null,
    redirect: null,
    zip: null,
    city: null,
    state: null,
    data: toWall(at),
    matchSource: 'direct',
    paidAt: toWall(at),
    utmifySentAt: sent ? toWall(sendAt) : null,
    capiSentAt: null,
    updatedAt: toWall(sent ? sendAt : at),
    integrationId: txid,
    funnelEvents: null,
    feeCovered: null,
  };
  return {
    base,
    createdAt: at,
    paidAt: at,
    utmifyAt: sent ? sendAt : null,
    capiAt: null,
    journey: null,
    synthetic: true,
    domain: null,
    pageSlug: null,
    pixKey: key,
    ua: null,
  };
}

/** Parcela/renovação de assinatura: nasce paga, lead_id sintético. */
export function makeInstallmentSeed(profile: Profile, rng: Rng, at: number): RecordSeed {
  const fk = fakerFor(profile);
  const amount = weighted(rng, [
    [20, 30],
    [30, 30],
    [50, 25],
    [100, 15],
  ] as const);
  const sent = chance(rng, profile.sentShare);
  const sendAt = at + intBetween(rng, 3, 8) * 1000;
  const firstName = fk.person.firstName();
  const lastName = fk.person.lastName();
  const base: IshLunaRecord = {
    leadId: `rec_${hex(rng, 12)}_p${intBetween(rng, 2, 14)}`,
    event: 'paid',
    cause: null,
    message: null,
    firstName,
    lastName,
    email: `${slugName(firstName)}.${slugName(lastName)}@${pick(rng, EMAIL_DOMAINS)}`,
    phone: null,
    amount: amount.toFixed(2),
    amountCents: amount * 100,
    currency: profile.currency,
    gateway: profile.installmentGateway,
    country: profile.country,
    ip: null,
    eventTime: Math.floor(at / 1000),
    pageUrl: null,
    userAgent: null,
    fbc: null,
    fbp: null,
    fbclid: null,
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    utmTerm: null,
    utmContent: null,
    redirect: null,
    zip: null,
    city: null,
    state: null,
    data: toWall(at),
    matchSource: 'lead_id',
    paidAt: toWall(at),
    utmifySentAt: sent ? toWall(sendAt) : null,
    capiSentAt: sent ? toWall(sendAt + 900) : null,
    updatedAt: toWall(sent ? sendAt : at),
    integrationId: `${profile.txidPrefix}${alnum(rng, 20, true)}`,
    funnelEvents: null,
    feeCovered: null,
  };
  return {
    base,
    createdAt: at,
    paidAt: at,
    utmifyAt: sent ? sendAt : null,
    capiAt: sent ? sendAt + 900 : null,
    journey: null,
    synthetic: true,
    domain: null,
    pageSlug: null,
    pixKey: null,
    ua: null,
  };
}

/** Todos os registros de um dia (hora de parede de SP), deterministicamente. */
export function generateDay(profile: Profile, day: string, todayStr: string): RecordSeed[] {
  if (profile.quietLastDays > 0) {
    const cutoff = ymd(addDays(parseWall(todayStr), -profile.quietLastDays));
    if (day > cutoff) return [];
  }
  const key = `${profile.slug}|${day}`;
  const rng = rngFor(key);
  fakerFor(profile).seed(hashString(key));
  const dayStart = wallToInstant(day);
  const dow = parseWall(day).getUTCDay();
  const factor = (dow === 0 || dow === 6 ? 0.82 : 1) * (0.85 + rng() * 0.3);
  const n = Math.round(profile.volume * factor);
  // A jornada só existe nos últimos 30 dias (instrumentação recente).
  const journeyCutoff = wallToInstant(ymd(addDays(parseWall(todayStr), -30)));

  const seeds: RecordSeed[] = [];
  for (let i = 0; i < n; i++) {
    seeds.push(makeCheckoutSeed(profile, rng, dayStart + hourOffsetMs(rng), { journeyCutoff }));
  }
  const paid = seeds.filter((s) => s.paidAt != null).length;
  if (profile.directPixKeys.length && profile.directShare > 0) {
    const directN = Math.round((paid * profile.directShare) / (1 - profile.directShare));
    for (let i = 0; i < directN; i++) seeds.push(makeDirectSeed(profile, rng, dayStart + hourOffsetMs(rng)));
  }
  if (profile.installmentGateway && profile.installmentShare > 0) {
    const instN = Math.round(paid * profile.installmentShare);
    const morning = HOUR_WEIGHTS.map((_, h) => (h >= 6 && h <= 11 ? 1 : 0.05));
    for (let i = 0; i < instN; i++) seeds.push(makeInstallmentSeed(profile, rng, dayStart + hourOffsetMs(rng, morning)));
  }
  return seeds;
}

/**
 * O registro como ele está em `now`: pendente antes do `paidAt`, pago depois;
 * envios e jornada só até o instante atual. `patch` (edições feitas pelo painel)
 * sobrescreve por último.
 */
export function materialize(seed: RecordSeed, now: number, patch?: Partial<IshLunaRecord> | null): IshLunaRecord | null {
  if (seed.createdAt > now) return null;
  const paid = seed.paidAt != null && seed.paidAt <= now;
  const r: IshLunaRecord = { ...seed.base };
  let updated = seed.createdAt;
  if (!paid) {
    r.event = 'initiate_checkout';
    r.paidAt = null;
    r.matchSource = null;
    r.utmifySentAt = null;
    r.capiSentAt = null;
  } else {
    updated = Math.max(updated, seed.paidAt!);
    if (seed.utmifyAt == null || seed.utmifyAt > now) r.utmifySentAt = null;
    else updated = Math.max(updated, seed.utmifyAt);
    if (seed.capiAt == null || seed.capiAt > now) r.capiSentAt = null;
    else updated = Math.max(updated, seed.capiAt);
  }
  if (seed.journey) {
    const events: FunnelEvent[] = [];
    for (const e of seed.journey) {
      if (e.at > now) break;
      events.push({ event: e.event, ts: new Date(e.at).toISOString(), extra: e.extra });
      updated = Math.max(updated, e.at);
    }
    r.funnelEvents = events;
  }
  r.updatedAt = toWall(updated);
  return patch ? { ...r, ...patch } : r;
}

export { toWall };
