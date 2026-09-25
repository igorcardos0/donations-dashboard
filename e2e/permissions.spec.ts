import { expect, login, test } from './fixtures';

test('analista só vê Análise e o próprio projeto', async ({ page }) => {
  await login(page, 'analista@demo.local');
  await expect(page).toHaveURL(/\/p\/lar-dos-bigodes\/analise/);
  const nav = page.getByRole('navigation').first();
  await expect(page.getByRole('link', { name: 'Análise' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Doações' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Equipe' })).toHaveCount(0);
  await page.goto('/p/lar-dos-bigodes/doacoes');
  await expect(page).toHaveURL(/\/sem-acesso/);
  void nav;
});

test('erro da API mostra "Tentar novamente" e recupera', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Abrir o painel do simulador' }).click();
  await page.getByRole('button', { name: '100%', exact: true }).click();
  await page.getByRole('button', { name: 'Fechar' }).click();
  // Navegação dentro do app (sem recarregar): a consulta de Doações falha.
  await page.getByRole('link', { name: 'Doações' }).first().click();
  await expect(page.getByRole('button', { name: 'Tentar novamente' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Abrir o painel do simulador' }).click();
  await page.getByRole('button', { name: '0%', exact: true }).click();
  await page.getByRole('button', { name: 'Fechar' }).click();
  // Recupera pelo botão ou sozinha no próximo ciclo do tempo real (8 s).
  await page.getByRole('button', { name: 'Tentar novamente' }).first().click({ timeout: 3000 }).catch(() => undefined);
  await expect(page.locator('tbody tr[data-lead]').first()).toBeVisible({ timeout: 15_000 });
});
