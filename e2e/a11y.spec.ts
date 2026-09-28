import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, login, test } from './fixtures';

/**
 * Auditoria WCAG 2.1 A/AA (axe) em todas as telas, nos temas claro e escuro,
 * e com os diálogos principais abertos.
 */
const PAGES = [
  '/p/patas-do-sol/visao-geral',
  '/p/patas-do-sol/doacoes',
  '/p/patas-do-sol/doacoes?lead=__first__',
  '/p/patas-do-sol/analise',
  '/p/patas-do-sol/analise/comportamento',
  '/p/patas-do-sol/analise/comportamento?ordem=sessions',
  '/p/recanto-verde/analise/comportamento',
  '/p/patas-do-sol/configuracoes/geral',
  '/p/patas-do-sol/configuracoes/contato',
  '/p/patas-do-sol/configuracoes/pagamentos',
  '/p/patas-do-sol/configuracoes/rastreamento',
  '/p/patas-do-sol/configuracoes/rastreamento/dominios',
  '/p/patas-do-sol/configuracoes/rastreamento/paginas',
  '/p/patas-do-sol/configuracoes/modulos',
  '/p/patas-do-sol/configuracoes/clarity',
  '/p/recanto-verde/configuracoes/clarity',
  '/p/patas-do-sol/configuracoes/avancado',
  '/p/daniel/doacoes',
  '/p/daniel/doacoes/manuais',
  '/p/daniel/doacoes/app',
  '/alertas',
  '/alertas?situacao=all',
  '/alertas?projeto=patas-do-sol&sinal=pagamentos_parados',
  '/alertas/lancamentos',
  '/alertas/lancamentos?projeto=lar-dos-bigodes&id=3',
  '/alertas/vigiar',
  '/alertas/vigiar?projeto=patas-do-sol',
  '/projetos',
  '/projetos/novo',
  '/integracoes/utmify',
  '/integracoes/pixels',
  '/equipe',
  '/notas?nota=conferencia-diaria',
  '/conta',
  '/sem-acesso',
  '/rota-que-nao-existe',
];

async function audit(page: Page, label: string): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return results.violations.map(
    (v) => `${label} :: ${v.id} (${v.impact}) — ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('\n    ')}`,
  );
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(700);
}

for (const theme of ['light', 'dark'] as const) {
  test(`axe: todas as telas (${theme})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.addInitScript((t) => localStorage.setItem('ui:theme', t), theme);
    await login(page);
    const problems: string[] = [];
    for (const path of PAGES) {
      if (path.includes('__first__')) {
        await page.goto('/p/patas-do-sol/doacoes');
        await settle(page);
        await page.locator('tbody tr[data-lead]').first().click();
      } else {
        await page.goto(path);
      }
      await settle(page);
      problems.push(...(await audit(page, path)));
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}

test('axe: login e diálogos', async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems: string[] = [];
  await page.goto('/entrar');
  await settle(page);
  problems.push(...(await audit(page, '/entrar')));
  await login(page);

  const dialogs: [string, (p: Page) => Promise<void>][] = [
    ['novo token', async (p) => { await p.goto('/integracoes/utmify'); await settle(p); await p.getByRole('button', { name: 'Novo token' }).click(); }],
    ['novo pixel', async (p) => { await p.goto('/integracoes/pixels'); await settle(p); await p.getByRole('button', { name: 'Novo pixel' }).click(); }],
    ['novo usuário', async (p) => { await p.goto('/equipe'); await settle(p); await p.getByRole('button', { name: 'Novo usuário' }).click(); }],
    ['acesso', async (p) => {
      await p.goto('/equipe'); await settle(p);
      await p.getByRole('button', { name: 'Ações para operador@demo.local' }).click();
      await p.getByRole('menuitem', { name: /Permissões e projetos/ }).click();
    }],
    ['inserir manual', async (p) => { await p.goto('/p/daniel/doacoes/manuais'); await settle(p); await p.getByRole('button', { name: 'Inserir registro' }).click(); }],
    ['campos manuais', async (p) => { await p.goto('/p/daniel/doacoes/manuais'); await settle(p); await p.getByRole('button', { name: 'Campos' }).click(); }],
    ['excluir projeto', async (p) => { await p.goto('/p/recanto-verde/configuracoes/avancado'); await settle(p); await p.getByRole('button', { name: 'Excluir projeto…' }).click(); }],
    ['filtros doações', async (p) => { await p.goto('/p/patas-do-sol/doacoes'); await settle(p); await p.getByRole('button', { name: /^Filtros/ }).click(); }],
    ['monitorar lançamento', async (p) => { await p.goto('/alertas/lancamentos'); await settle(p); await p.getByRole('button', { name: 'Monitorar lançamento' }).click(); }],
    ['coletar clarity', async (p) => { await p.goto('/p/patas-do-sol/analise/comportamento'); await settle(p); await p.getByRole('button', { name: 'Coletar agora' }).click(); }],
    ['paleta', async (p) => { await p.goto('/p/patas-do-sol/visao-geral'); await settle(p); await p.keyboard.press('Control+k'); }],
  ];
  for (const [label, open] of dialogs) {
    await open(page);
    await page.waitForTimeout(600);
    problems.push(...(await audit(page, label)));
    await page.keyboard.press('Escape');
  }
  expect(problems, problems.join('\n')).toEqual([]);
});
