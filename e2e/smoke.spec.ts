import { expect, login, test } from './fixtures';

test('login leva à visão geral com indicadores', async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/p\/patas-do-sol\/visao-geral/);
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible();
  for (const label of ['Checkouts iniciados', 'Doações pagas', 'Arrecadado', 'Conversão do checkout', 'Ticket médio']) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Últimas doações')).toBeVisible();
});

test('senha errada mostra erro e não entra', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('admin@demo.local');
  await page.getByLabel('Senha', { exact: true }).fill('errada');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
});

test('sair volta ao login e protege as rotas', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Menu do usuário' }).click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar/);
  await page.goto('/p/patas-do-sol/doacoes');
  await expect(page).toHaveURL(/\/entrar\?redirect=/);
});

test('tema escolhido persiste após recarregar', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Usar tema (escuro|claro)/ }).click();
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(dark);
});
