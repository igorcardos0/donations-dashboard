import type { Funnel, PixelRoute } from '@core/models';
import { normalizePixelKey } from './project-settings';

/**
 * Roteamento de pixels da Meta — o mesmo algoritmo do backend
 * (capi.service.ts → selectCredentials):
 *
 * 1. Só rotas ATIVAS do grupo, na ordem de criação.
 * 2. Com utm_campaign: a primeira rota cuja palavra-chave está CONTIDA no
 *    utm_campaign (sem diferenciar maiúsculas) recebe sozinha.
 * 3. Sem utm_campaign ou sem nenhuma palavra-chave contida: TODAS as rotas
 *    ativas recebem (inclusive as que têm palavra-chave), sem repetir pixel.
 */

export interface PixelCard {
  group: string;
  pixelId: string;
  tokenPreview: string;
  /** Condições (uma rota por palavra-chave), na ordem de criação. */
  routes: PixelRoute[];
  /** Nem todas as condições têm o mesmo token. */
  mixedToken: boolean;
  active: 'all' | 'some' | 'none';
}

export type RoutingResult =
  | { kind: 'match'; route: PixelRoute; keyword: string }
  | { kind: 'all'; pixels: { pixelId: string; tokenPreview: string }[]; reason: 'empty' | 'no-match' }
  | { kind: 'none' };

const byCreation = (a: PixelRoute, b: PixelRoute) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id;

export function keywordOf(r: Pick<PixelRoute, 'matchValue'>): string | null {
  return (r.matchValue ?? '').trim() || null;
}

/** Palavra-chave com espaço ou hífen só casa com o texto literal, nessa ordem. */
export function keywordHasLiteralTrap(value: string): boolean {
  return /[\s-]/.test(value.trim());
}

export function activeRoutesOf(routes: PixelRoute[], group: string): PixelRoute[] {
  const key = normalizePixelKey(group);
  return routes.filter((r) => r.funnel === key && r.isActive).sort(byCreation);
}

export function simulateRouting(routes: PixelRoute[], group: string, utmCampaign: string): RoutingResult {
  const active = activeRoutesOf(routes, group);
  if (!active.length) return { kind: 'none' };
  const hay = utmCampaign.toLowerCase();
  if (hay) {
    const hit = active.find((r) => {
      const k = keywordOf(r);
      return !!k && hay.includes(k.toLowerCase());
    });
    if (hit) return { kind: 'match', route: hit, keyword: keywordOf(hit)! };
  }
  // O backend tira repetição por pixel + token; o navegador só vê o preview do token.
  const seen = new Set<string>();
  const pixels = active
    .filter((r) => {
      const id = `${r.pixelId} ${r.tokenPreview}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map((r) => ({ pixelId: r.pixelId, tokenPreview: r.tokenPreview }));
  return { kind: 'all', pixels, reason: hay ? 'no-match' : 'empty' };
}

/** Rotas agrupadas por grupo e, dentro dele, por pixel (um "cartão" por pixel). */
export function groupPixelRoutes(routes: PixelRoute[]): { group: string; cards: PixelCard[] }[] {
  const groups = new Map<string, PixelRoute[]>();
  for (const r of [...routes].sort(byCreation)) {
    const list = groups.get(r.funnel) ?? [];
    list.push(r);
    groups.set(r.funnel, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([group, list]) => {
      const cards = new Map<string, PixelRoute[]>();
      for (const r of list) cards.set(r.pixelId, [...(cards.get(r.pixelId) ?? []), r]);
      return {
        group,
        cards: [...cards.entries()].map(([pixelId, rs]) => {
          const on = rs.filter((r) => r.isActive).length;
          return {
            group,
            pixelId,
            tokenPreview: rs[0].tokenPreview,
            routes: rs,
            mixedToken: rs.some((r) => r.tokenPreview !== rs[0].tokenPreview),
            active: on === rs.length ? 'all' : on ? 'some' : 'none',
          } satisfies PixelCard;
        }),
      };
    });
}

// ---------- "Usado por" ----------

export interface Usage {
  slug: string;
  name: string;
  /** Onde o projeto usa (ex.: "Padrão do projeto", "Pix direto"). */
  places: string[];
}

const TOKEN_FIELDS: [keyof Funnel, string][] = [
  ['utmifyTokenId', 'Padrão do projeto'],
  ['leadMatchUtmifyTokenId', 'Checkout'],
  ['firstNameFallbackUtmifyTokenId', 'Identificação pelo nome'],
  ['directDonationUtmifyTokenId', 'Pix direto'],
  ['directDonationCardUtmifyTokenId', 'Cartão'],
  ['wooviDirectDonationUtmifyTokenId', 'Pix direto (Woovi)'],
  ['recurringUtmifyTokenId', 'Recorrente'],
];

const PIXEL_FIELDS: [keyof Funnel, string][] = [
  ['leadMatchPixelKey', 'Checkout'],
  ['firstNameFallbackPixelKey', 'Identificação pelo nome'],
  ['directDonationPixelKey', 'Pix direto'],
  ['directDonationCardPixelKey', 'Cartão'],
  ['wooviDirectDonationPixelKey', 'Pix direto (Woovi)'],
  ['recurringPixelKey', 'Recorrente'],
];

function usage(funnels: Funnel[], match: (f: Funnel) => string[]): Usage[] {
  return funnels
    .map((f) => ({ slug: f.slug, name: f.name, places: match(f) }))
    .filter((u) => u.places.length)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Projetos que referenciam o token (colunas do projeto; domínio/página não entram). */
export function tokenUsage(funnels: Funnel[], tokenId: number): Usage[] {
  return usage(funnels, (f) => TOKEN_FIELDS.filter(([k]) => f[k] === tokenId).map(([, label]) => label));
}

/**
 * Projetos que mandam eventos para o grupo. A chave própria do projeto
 * (funnelKey) conta quando nenhum cenário tem grupo definido acima dela.
 */
export function pixelGroupUsage(funnels: Funnel[], group: string): Usage[] {
  const key = normalizePixelKey(group);
  return usage(funnels, (f) => {
    const places = PIXEL_FIELDS.filter(([k]) => typeof f[k] === 'string' && normalizePixelKey(f[k] as string) === key).map(([, l]) => l);
    if (!f.leadMatchPixelKey && normalizePixelKey(f.funnelKey) === key) places.unshift('Chave própria do projeto');
    return places;
  });
}

export interface RoutingLine {
  /** Quando: 'utm_campaign contém "LUNA"' ou o caso geral. */
  when: string;
  keyword: string | null;
  pixels: string[];
}

/** "Para onde vai o evento" de um grupo, na ordem em que o backend testa. */
export function routingSummary(routes: PixelRoute[], group: string): RoutingLine[] {
  const active = activeRoutesOf(routes, group);
  if (!active.length) return [];
  const keyworded = active.filter((r) => keywordOf(r));
  const lines: RoutingLine[] = keyworded.map((r) => ({ when: `utm_campaign contém "${keywordOf(r)}"`, keyword: keywordOf(r), pixels: [r.pixelId] }));
  lines.push({
    when: keyworded.length ? 'Nenhuma palavra-chave acima (ou utm_campaign vazio)' : 'Qualquer utm_campaign',
    keyword: null,
    pixels: [...new Set(active.map((r) => r.pixelId))],
  });
  return lines;
}
