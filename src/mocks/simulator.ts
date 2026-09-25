import { db } from './db/db';
import { now } from './db/clock';
import { SIM_INTERVAL_S } from './db/settings';
import { makeCheckoutSeed, makeDirectSeed, makeInstallmentSeed } from './generator/records';
import { PROFILES, type Profile } from './generator/profiles';
import { chance, intBetween, weighted } from './util';

/**
 * Simulador "ao vivo": cria checkouts em tempo real (parte vira paga de 20 s a
 * 3 min depois), Pix diretos e parcelas. Um relógio de 1 s processa a fila, o que
 * deixa a pausa confiável.
 */

function activeProfiles(): Profile[] {
  return db.state.funnels
    .filter((f) => f.isActive && PROFILES[f.slug] && PROFILES[f.slug].quietLastDays === 0)
    .map((f) => PROFILES[f.slug]);
}

function spawn(profile: Profile, opts: { forcePaid?: boolean } = {}): void {
  const rng = Math.random;
  const t = now();
  const roll = rng();
  if (!opts.forcePaid && profile.directPixKeys.length && roll < 0.08) {
    db.addLiveSeed(profile.slug, makeDirectSeed(profile, rng, t));
    return;
  }
  if (!opts.forcePaid && profile.installmentGateway && roll < 0.1) {
    db.addLiveSeed(profile.slug, makeInstallmentSeed(profile, rng, t));
    return;
  }
  const paid = opts.forcePaid ?? chance(rng, 0.3);
  const seed = makeCheckoutSeed(profile, rng, t, {
    forcePaid: paid,
    paidDelayMs: opts.forcePaid ? intBetween(rng, 2, 30) * 1000 : intBetween(rng, 20, 180) * 1000,
  });
  db.addLiveSeed(profile.slug, seed);
}

let timer: ReturnType<typeof setInterval> | null = null;
let elapsed = 0;
const burst: { at: number; profile: Profile }[] = [];

export function startSimulator(): void {
  if (timer) return;
  timer = setInterval(() => {
    const t = now();
    while (burst.length && burst[0].at <= t) spawn(burst.shift()!.profile, { forcePaid: true });
    if (!db.settings.simulatorOn || document.hidden) return;
    elapsed += 1;
    if (elapsed < SIM_INTERVAL_S[db.settings.simulatorSpeed]) return;
    elapsed = 0;
    const profiles = activeProfiles();
    if (!profiles.length) return;
    spawn(weighted(Math.random, profiles.map((p) => [p, p.volume] as const)));
  }, 1000);
}

/** "Pico de doações": 20 doações pagas nos próximos 30 s, no projeto informado. */
export function donationSpike(slug: string): void {
  const profile = PROFILES[slug] ?? PROFILES['patas-do-sol'];
  const t = now();
  for (let i = 0; i < 20; i++) burst.push({ at: t + Math.floor((i / 20) * 30_000), profile });
  burst.sort((a, b) => a.at - b.at);
}
