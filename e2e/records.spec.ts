import { expect, login, test } from './fixtures';

test('filtros da URL são restaurados no reload', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes?vis=pagos&p=last7');
  await expect(page.getByRole('button', { name: 'Pagos' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Visão: Pagos')).toBeVisible();
  await expect(page.getByRole('button', { name: /Período: Últimos 7 dias/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Período: Últimos 7 dias/ })).toBeVisible();
  const rows = page.locator('tbody tr[data-lead]');
  await expect(rows.first()).toBeVisible();
  await expect(rows.first().getByText('Pago', { exact: true })).toBeVisible();
});

test('trocar de projeto mantém período e visão', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes?vis=pagos&p=yesterday');
  await page.getByRole('button', { name: 'Trocar de projeto' }).click();
  await page.getByRole('option', { name: /Lar dos Bigodes/ }).click();
  await expect(page).toHaveURL(/\/p\/lar-dos-bigodes\/doacoes/);
  await expect(page).toHaveURL(/p=yesterday/);
  await expect(page).toHaveURL(/vis=pagos/);
});

test('gaveta abre pelo clique e fica na URL', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes?p=yesterday');
  await page.locator('tbody tr[data-lead]').first().click();
  await expect(page).toHaveURL(/lead=/);
  await expect(page.getByRole('heading', { name: 'Jornada do doador' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/lead=/);
});

test('conferência manual: marcar como pago dispara o envio', async ({ page }) => {
  await login(page);
  await page.goto('/p/daniel/doacoes?p=yesterday');
  const pending = page.locator('tbody tr[data-lead]', { has: page.getByRole('button', { name: 'Marcar pago' }) }).first();
  await pending.getByRole('button', { name: 'Marcar pago' }).click();
  await page.getByLabel('Valor pago (R$)').fill('75,50');
  await page.getByRole('button', { name: 'Salvar e enviar' }).click();
  await expect(page.getByText(/Pagamento salvo\. Utmify:/)).toBeVisible();
});

test('filtro por campanha vira chip removível', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes?p=yesterday&camp=RESGATE%20LUNA%20CBO%2012');
  await expect(page.getByText('Campanha:')).toBeVisible();
  await page.getByRole('button', { name: 'Remover filtro Campanha' }).click();
  await expect(page).not.toHaveURL(/camp=/);
});

test('gaveta aberta por link busca o registro direto (fora da página atual)', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes?p=last7');
  const last = page.locator('tbody tr[data-lead]').last();
  const id = await last.getAttribute('data-lead');
  await page.goto(`/p/patas-do-sol/doacoes?p=today&lead=${id}`);
  await expect(page.getByRole('heading', { name: 'Jornada do doador' })).toBeVisible();
});
