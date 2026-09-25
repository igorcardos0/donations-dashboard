import type { SlugConfig } from '@core/models';
import {
  changedFields,
  funnelKeyFor,
  normalizePixKeys,
  normalizePixelKey,
  parsePeopleCount,
  slugIssue,
  slugify,
  textOrNull,
  txidMarkerFor,
  webhookUrls,
} from './project-settings';
import {
  emptySlugConfig,
  hasSlugOverride,
  mergeDomainConfigs,
  planSlugSave,
  productPreview,
  resolveDomain,
  subdomainLabel,
  resolveProject,
  resolveScenario,
  type TrackingValues,
} from './tracking';

const base: TrackingValues = { name: 'Abrigo Patas do Sol', funnelKey: 'PATAS_DO_SOL' };

describe('cadastro do projeto', () => {
  it('slugify, chave interna e marcador do TXID', () => {
    expect(slugify('  Abrigo São Francisco! ')).toBe('abrigo-sao-francisco');
    expect(funnelKeyFor('patas-do-sol')).toBe('PATAS_DO_SOL');
    expect(txidMarkerFor('patas-do-sol')).toBe('PATASD');
    expect(slugIssue('a')).toMatch(/2 a 40/);
    expect(slugIssue('-abc')).toMatch(/hífen/);
    expect(slugIssue('abc-1')).toBeNull();
  });

  it('texto vazio vira null; chaves Pix uma por linha sem repetição', () => {
    expect(textOrNull('  ')).toBeNull();
    expect(textOrNull(' x ')).toBe('x');
    expect(normalizePixKeys('a@x.org; b@x.org\n\na@x.org')).toBe('a@x.org\nb@x.org');
    expect(normalizePixKeys(' \n ')).toBeNull();
    expect(normalizePixelKey('patas do-sol')).toBe('PATAS_DO_SOL');
    expect(parsePeopleCount('1.204')).toBe(1204);
    expect(parsePeopleCount('')).toBeNull();
  });

  it('changedFields manda só o que mudou', () => {
    expect(changedFields({ name: 'A', phone: null, isActive: true }, { name: 'A', phone: null, isActive: false })).toEqual({ isActive: false });
  });

  it('URLs de webhook por gateway', () => {
    const f = {
      slug: 'x',
      webhookProvider: 'woovi',
      donationRegionUs: false,
      wooviDirectDonationEnabled: true,
      webhookInfopagoDirectApiPath: '/api/wh/infopago/direct/x',
      icApiPath: '/api/ic/x',
      kind: 'full',
    };
    const urls = webhookUrls(f, 'https://api.exemplo.org/').map((u) => u.url);
    expect(urls).toContain('https://api.exemplo.org/api/wh/infopago/direct/x');
    expect(urls).toContain('https://api.exemplo.org/api/wh/woovi/direct');
    expect(webhookUrls({ ...f, donationRegionUs: true }, 'https://a.org').map((u) => u.key)).toEqual(['givewp', 'ic']);
  });
});

describe('herança dos envios', () => {
  it('padrão do projeto cai na plataforma, no nome e em "donation"', () => {
    const p = resolveProject(base);
    expect(p.platform).toEqual({ value: 'Abrigo Patas do Sol', source: 'default' });
    expect(p.label.value).toBe('Abrigo Patas do Sol');
    expect(p.code).toEqual({ value: 'donation', source: 'default' });
    expect(p.pixel.value).toBe('PATAS_DO_SOL');
    expect(resolveProject({ ...base, utmifyPlatform: 'SOS', productLabel: '' }).label).toEqual({ value: 'SOS', source: 'project' });
  });

  it('Pix direto herda o pixel do Checkout e o resto do projeto', () => {
    const v = { ...base, productLabel: 'SOS', utmifyTokenId: 1, leadMatchPixelKey: 'LUNA', directDonationProductSuffix: 'Pix Direto' };
    const d = resolveScenario(v, 'directPix');
    expect(d.pixel).toEqual({ value: 'LUNA', source: 'checkout' });
    expect(d.token).toEqual({ value: 1, source: 'project' });
    expect(d.suffix).toEqual({ value: 'Pix Direto', source: 'own' });
    expect(d.tracking).toEqual({ value: 'SOS', source: 'default' });
    expect(resolveScenario(base, 'directPix').tracking.value).toBe('Abrigo Patas do Sol Pix');
  });

  it('Cartão herda do Pix direto, preservando a origem real', () => {
    const v = { ...base, directDonationUtmifyTokenId: 3, directDonationProductSuffix: 'Pix', utmifyPlatform: 'SOS' };
    const c = resolveScenario(v, 'card');
    expect(c.token).toEqual({ value: 3, source: 'directPix' });
    expect(c.suffix).toEqual({ value: 'Pix', source: 'directPix' });
    expect(c.platform).toEqual({ value: 'SOS', source: 'project' });
    expect(resolveScenario({ ...v, directDonationCardProductSuffix: 'Cartão' }, 'card').suffix.source).toBe('own');
  });

  it('Recorrente herda do Checkout e tem sufixo padrão', () => {
    const r = resolveScenario({ ...base, leadMatchProductLabel: 'SOS Luna' }, 'recurring');
    expect(r.label).toEqual({ value: 'SOS Luna', source: 'checkout' });
    expect(r.suffix).toEqual({ value: 'Pix Recorrente', source: 'default' });
  });

  it('nome do produto na Utmify', () => {
    expect(productPreview('SOS', 'Pix Direto')).toBe('SOS R$ {valor} Pix Direto');
    expect(productPreview('Kind Paws', null, 'USD')).toBe('Kind Paws $ {valor}');
  });
});

describe('configuração por domínio e por página', () => {
  it('domínios descobertos + salvos, normalizados', () => {
    const rows = mergeDomainConfigs(['WWW.b.org', 'a.org'], [{ ...mergeDomainConfigs(['b.org'], [])[0], utmifyEnabled: true }]);
    expect(rows.map((r) => r.domain)).toEqual(['a.org', 'b.org']);
    expect(rows[1].utmifyEnabled).toBe(true);
    expect(rows[0].productCode).toBe('01');
  });

  it('domínio não herda do projeto: cai direto nos padrões fixos', () => {
    const d = resolveDomain({ platform: '', code: '02' }, base);
    expect(d.platform).toEqual({ value: 'Abrigo Patas do Sol', source: 'default' });
    expect(d.label.value).toBe('Abrigo Patas do Sol');
    expect(d.code).toEqual({ value: '02', source: 'own' });
    expect(d.pixel.value).toBe('PATAS_DO_SOL');
  });

  it('subdomínio da página, como o backend', () => {
    expect(subdomainLabel('doar.paws.example.org')).toBe('doar');
    expect(subdomainLabel('www.paws.example.org')).toBe('');
    expect(subdomainLabel('10.0.0.1')).toBe('');
    expect(subdomainLabel(null)).toBe('');
  });

  it('página nova não muda nada; desligar envios é uma alteração', () => {
    const c = emptySlugConfig('luna', '');
    expect(hasSlugOverride(c)).toBe(false);
    expect(hasSlugOverride({ ...c, capiEnabled: false })).toBe(true);
  });

  it('plano de salvamento mostra o que será apagado', () => {
    const saved: SlugConfig[] = [
      { ...emptySlugConfig('luna', ''), productLabel: 'SOS Luna' },
      { ...emptySlugConfig('racao', ''), pixelKeys: ['X'] },
    ];
    const cards = [
      { ...saved[0], productLabel: 'SOS Luna 2' },
      { ...emptySlugConfig('castra', ''), utmifyEnabled: false, capiEnabled: false },
    ];
    const plan = planSlugSave(saved, cards, '');
    expect(plan.removed).toEqual(['racao']);
    expect(plan.added).toEqual(['castra']);
    expect(plan.changed).toEqual(['luna']);
    expect(plan.silenced).toEqual(['castra']);
    expect(plan.payload.map((c) => c.pageSlug)).toEqual(['castra', 'luna']);
  });
});
