import { expect, login, test } from './fixtures';

test('análise aponta o público que perde conversão', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/analise');
  await expect(page.getByRole('heading', { name: 'Oportunidades' })).toBeVisible();
  const row = page.getByRole('row', { name: /Chrome · Android ≤12/ });
  await expect(row).toContainText('Android antigo');
  await expect(row).toContainText('confirmado');
  await page.getByRole('tab', { name: 'Sistema', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Conversão por sistema' })).toContainText('iOS');
  await page.getByRole('button', { name: 'Recalcular' }).click();
  await expect(page.getByText(/Calculado em/)).toBeVisible();
});

test('analista acessa a análise do próprio projeto', async ({ page }) => {
  await login(page, 'analista@demo.local');
  await expect(page).toHaveURL(/\/p\/lar-dos-bigodes\/analise/);
  await expect(page.getByText('Recuperável estimado')).toBeVisible();
});

test('registros manuais: validação do CNPJ, inserir e excluir', async ({ page }) => {
  await login(page);
  await page.goto('/p/daniel/doacoes/manuais');
  const count = page.locator('app-kpi-card', { hasText: 'Registros' });
  await expect(count).toContainText('46');
  await page.getByRole('button', { name: 'Inserir registro' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome *').fill('Teste E2E');
  await dialog.getByLabel('Valor *').fill('5000');
  await dialog.getByLabel('CNPJ').fill('123');
  await dialog.getByRole('button', { name: 'Salvar registro' }).click();
  await expect(dialog.getByText('deve ter 14 dígitos (CNPJ)')).toBeVisible();
  await dialog.getByLabel('CNPJ').fill('12345678000190');
  await expect(dialog.getByLabel('CNPJ')).toHaveValue('12.345.678/0001-90');
  await dialog.getByRole('button', { name: 'Salvar registro' }).click();
  await expect(page.getByText('Registro salvo')).toBeVisible();
  await expect(count).toContainText('47');

  await page.getByRole('searchbox', { name: 'Buscar registros manuais' }).fill('Teste E2E');
  await page.getByRole('checkbox', { name: /Selecionar registro de/ }).first().check();
  await page.getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByText('Nenhum registro para os filtros atuais.')).toBeVisible();
});

test('módulo desligado mostra o caminho para ligar', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes/manuais');
  await expect(page.getByText('Módulo desligado neste projeto')).toBeVisible();
});

test('atribuição do app: filtro de status', async ({ page }) => {
  await login(page);
  await page.goto('/p/daniel/doacoes/app');
  await page.getByLabel('Status').selectOption('donated');
  await expect(page.locator('tbody tr').first()).toContainText('Doou (baixa confiança)');
  await expect(page.locator('tbody')).not.toContainText('Pendente');
});
