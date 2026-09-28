import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, login, test } from './fixtures';

/**
 * Celular: nenhuma tela rola para o lado e os valores cabem nos cards.
 * 320 px é o menor celular em uso (iPhone SE de 1ª geração, Androids compactos);
 * 390 px, o iPhone comum. Tabelas largas rolam dentro do próprio card — isso pode.
 */
const PAGES = [
  '/p/patas-do-sol/visao-geral',
  '/p/patas-do-sol/doacoes',
  '/p/patas-do-sol/analise/conversao',
  '/p/patas-do-sol/analise/comportamento',
  '/p/patas-do-sol/configuracoes/geral',
  '/p/patas-do-sol/configuracoes/contato',
  '/p/patas-do-sol/configuracoes/pagamentos',
  '/p/patas-do-sol/configuracoes/rastreamento',
  '/p/patas-do-sol/configuracoes/rastreamento/dominios',
  '/p/patas-do-sol/configuracoes/rastreamento/paginas',
  '/p/patas-do-sol/configuracoes/modulos',
  '/p/patas-do-sol/configuracoes/clarity',
  '/p/patas-do-sol/configuracoes/avancado',
  '/p/daniel/visao-geral',
  '/p/daniel/doacoes/manuais',
  '/p/daniel/doacoes/app',
  '/alertas?situacao=all',
  '/alertas/lancamentos',
  '/alertas/lancamentos?projeto=lar-dos-bigodes&id=3',
  '/alertas/vigiar?projeto=patas-do-sol',
  '/projetos',
  '/projetos/novo',
  '/integracoes/utmify',
  '/integracoes/pixels',
  '/equipe',
  '/notas?nota=conferencia-diaria',
  '/conta',
];

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(500);
}

/** A página rola para o lado, ou o valor de um indicador passa da borda do card. */
function problems(page: Page, label: string): Promise<string[]> {
  return page.evaluate((label) => {
    const out: string[] = [];
    const extra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    if (extra > 0) out.push(`${label}: a página rola ${extra}px para o lado`);
    for (const card of document.querySelectorAll('app-kpi-card')) {
      const edge = card.getBoundingClientRect().right;
      for (const el of card.querySelectorAll('div')) {
        if (el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > edge + 1) {
          out.push(`${label}: indicador vaza do card — ${el.textContent?.trim()}`);
        }
      }
    }
    return out;
  }, label);
}

for (const width of [320, 390]) {
  test(`celular ${width} px: nenhuma tela rola para o lado nem vaza indicador`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await login(page);
    const found: string[] = [];
    for (const path of PAGES) {
      await page.goto(path);
      await settle(page);
      found.push(...(await problems(page, path)));
    }
    // Gaveta da doação e filtros: em tela cheia no celular.
    await page.goto('/p/patas-do-sol/doacoes');
    await settle(page);
    await page.getByRole('list', { name: 'Doações' }).getByRole('button').first().click();
    // O cdk-dialog-container não tem tamanho; quem ocupa a tela é o conteúdo da gaveta.
    const drawer = page.locator('hlm-sheet-content');
    await expect(drawer).toBeVisible();
    expect((await drawer.boundingBox())?.width).toBeGreaterThanOrEqual(width - 1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const results = page.getByRole('button', { name: /^Ver \d+ resultados/ });
    await expect(results).toBeInViewport({ ratio: 1 });
    expect(found, found.join('\n')).toEqual([]);
  });
}

test('celular: o topo cabe inteiro (avatar e sino à vista em 320 px)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await login(page);
  await expect(page.getByRole('button', { name: 'Menu do usuário' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: /^Alertas/ })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Trocar de projeto' })).toBeInViewport({ ratio: 1 });
});

test('celular: listas em cards (Equipe, Tokens) e passos do novo projeto passam no axe', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  const violations: string[] = [];
  for (const path of ['/equipe', '/integracoes/utmify', '/projetos/novo', '/p/patas-do-sol/visao-geral', '/conta']) {
    await page.goto(path);
    await settle(page);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    violations.push(...r.violations.map((v) => `${path} :: ${v.id} — ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('\n    ')}`));
  }
  expect(violations, violations.join('\n')).toEqual([]);
  // As ações de cada pessoa ficam à vista no card (na tabela, só rolando para o lado).
  await page.goto('/equipe');
  await expect(page.getByRole('button', { name: 'Ações para operador@demo.local' })).toBeInViewport();
});
