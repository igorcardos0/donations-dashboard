import { expect, login, test } from './fixtures';

test('comportamento: indicadores, atrito por página e mapa de calor no Clarity', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await login(page);
  await page.goto('/p/patas-do-sol/analise');
  // Links antigos caem na Conversão; a aba leva ao Comportamento.
  await expect(page).toHaveURL(/\/analise\/conversao/);
  await page.getByRole('navigation', { name: 'Tipo de análise' }).getByRole('link', { name: 'Comportamento na página' }).click();
  await expect(page.getByRole('heading', { name: 'Comportamento na página', level: 1 })).toBeVisible();
  await expect(page.locator('app-kpi-card', { hasText: 'Cliques de raiva' })).toContainText('%');

  const pages = page.getByRole('table', { name: 'Atrito por página' });
  // A página do cartão tem o pior atrito na demo: lidera por cliques de raiva.
  await expect(pages.getByRole('row').nth(1)).toContainText('/doar/cartao');
  const heatmap = pages.getByRole('link', { name: /^Mapa de calor de patas-do-sol\.sosanimalhelp\.org\/doar\/cartao/ });
  await expect(heatmap).toHaveAttribute('href', 'https://clarity.microsoft.com/projects/view/p4t4sd0s0l/heatmaps');
  await expect(heatmap).toHaveAttribute('target', '_blank');

  await page.getByLabel('Ordenar por').selectOption('sessions');
  await expect(page).toHaveURL(/ordem=sessions/);
  await expect(pages.getByRole('row').nth(1)).not.toContainText('/doar/cartao');

  // Dia anterior: a URL guarda o dia e os indicadores comparam com a coleta de antes.
  const days = page.getByLabel('Dia da coleta');
  const second = await days.locator('option').nth(1).getAttribute('value');
  await days.selectOption(second!);
  await expect(page).toHaveURL(new RegExp(`dia=${second}`));
  await expect(page.getByText(/^vs \d{2}\/\d{2}\/\d{4}$/).first()).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar dados para IA (JSON)' }).click();
  expect((await download).suggestedFilename()).toBe(`clarity-patas-do-sol-${second}.json`);
});

test('coletar agora gasta cota e avisa quando acaba', async ({ page }) => {
  await login(page);
  await page.goto('/p/lar-dos-bigodes/analise/comportamento');
  await expect(page.getByText('Cota da API do Clarity hoje: 0 de 6 chamadas')).toBeVisible();
  for (const expected of ['Coleta concluída', 'Coleta concluída']) {
    await page.getByRole('button', { name: 'Coletar agora' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Coletar' }).click();
    await expect(page.getByText(expected).last()).toBeVisible();
  }
  await expect(page.getByText('Cota da API do Clarity hoje: 6 de 6 chamadas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Coletar agora' })).toBeDisabled();
});

test('projeto sem Clarity: conectar pelas Configurações', async ({ page }) => {
  await login(page);
  await page.goto('/p/recanto-verde/analise/comportamento');
  await expect(page.getByText('Clarity não configurado neste projeto')).toBeVisible();
  await page.getByRole('link', { name: 'Configurar o Clarity' }).click();
  await expect(page).toHaveURL(/\/p\/recanto-verde\/configuracoes\/clarity/);

  await page.getByLabel('ID do projeto no Clarity').fill('abc-123');
  await page.getByRole('button', { name: 'Conectar o Clarity' }).click();
  await expect(page.getByText('Use só letras e números (4 a 32).')).toBeVisible();
  await expect(page.getByText('Cole o token de exportação do Clarity.')).toBeVisible();

  await page.getByLabel('ID do projeto no Clarity').fill('recanto42');
  await page.getByLabel('Token de exportação').fill('eyJhbGciOiJSUzI1NiIsImtpZCI6IjQ4');
  await page.getByRole('button', { name: 'Conectar o Clarity' }).click();
  await expect(page.getByText('Clarity conectado')).toBeVisible();
  await expect(page.getByText('••••IjQ4', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Ver comportamento na página' }).click();
  await expect(page.getByText('Ainda não há coletas')).toBeVisible();
  await page.getByRole('button', { name: 'Coletar agora' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Coletar' }).click();
  await expect(page.getByRole('table', { name: 'Atrito por página' })).toBeVisible();
});

test('analista vê o Comportamento sem coletar nem configurar', async ({ page }) => {
  await login(page, 'analista@demo.local');
  await page.goto('/p/lar-dos-bigodes/analise/comportamento');
  await expect(page.getByRole('heading', { name: 'Comportamento na página', level: 1 })).toBeVisible();
  // Sem clarity.sync nem abrigos.view: nada de coletar nem de ir às Configurações.
  await expect(page.getByRole('button', { name: 'Coletar agora' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
});

test('link com filtros: a URL manda nos seletores, até depois de recarregar', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/analise/comportamento');
  const days = page.getByLabel('Dia da coleta');
  const second = await days.locator('option').nth(1).getAttribute('value');
  await page.goto(`/p/patas-do-sol/analise/comportamento?dia=${second}&ordem=sessions`);
  await expect(page.getByRole('status').filter({ hasText: 'Coleta de' })).toBeVisible();
  await expect(days).toHaveValue(second!);
  await expect(page.getByLabel('Ordenar por')).toHaveValue('sessions');
});

test('link antigo da Análise antes de entrar: abre a Conversão com os filtros depois do login', async ({ page }) => {
  await page.goto('/p/lar-dos-bigodes/analise?p=last7');
  await expect(page).toHaveURL(/\/entrar/);
  await page.getByLabel('E-mail').fill('analista@demo.local');
  await page.getByLabel('Senha', { exact: true }).fill('Demo@2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/p\/lar-dos-bigodes\/analise\/conversao\?p=last7/);
});

test('no celular a página não rola para o lado (as tabelas rolam dentro delas)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page);
  await page.goto('/p/patas-do-sol/analise/comportamento');
  await expect(page.getByRole('table', { name: 'Atrito por página' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
