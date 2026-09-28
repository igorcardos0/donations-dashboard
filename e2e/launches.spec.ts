import { expect, login, test } from './fixtures';

test('lançamentos em Alertas: observação com marcos, monitor da página e alertas da página', async ({ page }) => {
  await login(page);
  await page.goto('/alertas');
  await page.getByRole('navigation', { name: 'Alertas e monitoramento' }).getByRole('link', { name: 'Lançamentos' }).click();
  await expect(page).toHaveURL(/\/alertas\/lancamentos/);
  await expect(page.getByRole('heading', { name: 'Em observação (1)' })).toBeVisible();

  const card = page.locator('app-launch-card', { hasText: 'doe.paws.example.org/inverno' });
  // Sem filtro, cada lançamento diz de que projeto é.
  await expect(card).toContainText('Abrigo Patas do Sol');
  await expect(card.getByText(/Em observação · \d+ h restantes/)).toBeVisible();
  await expect(card.getByText('Página no ar', { exact: true })).toBeVisible();
  const steps = card.getByRole('list', { name: /Marcos da observação/ });
  await expect(steps.locator(':scope > li')).toHaveCount(4);
  await expect(steps.getByText('Marco de 6 h: atenção.')).toBeVisible();
  await expect(steps.getByText(/^Próximo, às \d{2}:\d{2}$/)).toBeVisible();
  await expect(card.getByText('Atrito na página (Clarity)')).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Encerrados' })).toBeVisible();
  await expect(page.locator('app-launch-card', { hasText: 'doar.paws.example.org/racao' }).getByText('Saudável', { exact: true })).toBeVisible();

  // Filtro de projeto entra na URL.
  await page.getByLabel('Projeto', { exact: true }).selectOption('lar-dos-bigodes');
  await expect(page).toHaveURL(/projeto=lar-dos-bigodes/);
  await expect(page.getByRole('heading', { name: 'Em observação (0)' })).toBeVisible();
  await expect(page.locator('app-launch-card', { hasText: 'ajude.whiskers.example.org/gatil' })).not.toContainText('Lar dos Bigodes ·');
});

test('monitorar lançamento: pede o projeto, valida o endereço, recusa domínio desconhecido e encerra', async ({ page }) => {
  await login(page);
  await page.goto('/alertas/lancamentos');
  await page.getByRole('button', { name: 'Monitorar lançamento' }).click();
  const dialog = page.getByRole('dialog');
  const url = dialog.getByLabel('Endereço da página');

  // Sem filtro de projeto, o diálogo pede o projeto.
  await url.fill('https://doe.paws.example.org/natal');
  await dialog.getByRole('button', { name: 'Monitorar por 24 h' }).click();
  await expect(dialog.getByText('Escolha o projeto da página.')).toBeVisible();
  await dialog.getByLabel('Projeto').selectOption('patas-do-sol');

  await url.fill('http://doe.paws.example.org/natal');
  await dialog.getByRole('button', { name: 'Monitorar por 24 h' }).click();
  await expect(dialog.getByText('Use o endereço com https://.')).toBeVisible();

  await url.fill('https://outro-site.com/natal');
  await dialog.getByRole('button', { name: 'Monitorar por 24 h' }).click();
  await expect(dialog.getByRole('alert')).toContainText('não aparece nos checkouts deste projeto');

  await url.fill('https://doe.paws.example.org/natal?utm_source=x');
  await dialog.getByRole('button', { name: 'Monitorar por 24 h' }).click();
  await expect(page.getByText('Página em observação por 24 h')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Em observação (2)' })).toBeVisible();

  const card = page.locator('app-launch-card', { hasText: 'https://doe.paws.example.org/natal' });
  await expect(card.getByText('Pedido por admin@demo.local', { exact: false })).toBeVisible();
  await card.getByRole('button', { name: 'Encerrar observação' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Encerrar' }).click();
  await expect(page.getByRole('heading', { name: 'Em observação (1)' })).toBeVisible();
  await expect(page.locator('app-launch-card', { hasText: 'https://doe.paws.example.org/natal' }).getByText('Observação encerrada', { exact: true })).toBeVisible();
});

test('com o projeto no filtro, o diálogo não pergunta o projeto', async ({ page }) => {
  await login(page);
  await page.goto('/alertas/lancamentos?projeto=patas-do-sol');
  await page.getByRole('button', { name: 'Monitorar lançamento' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Endereço da página')).toBeVisible();
  await expect(dialog.getByLabel('Projeto')).toHaveCount(0);
});

test('link antigo do aviso (/p/:slug/analise/lancamentos?id=) abre o lançamento em Alertas', async ({ page }) => {
  await login(page);
  await page.goto('/p/lar-dos-bigodes/analise/lancamentos?id=3');
  await expect(page).toHaveURL(/\/alertas\/lancamentos\?.*id=3/);
  await expect(page).toHaveURL(/projeto=lar-dos-bigodes/);
  const card = page.locator('#lancamento-3');
  await expect(card).toHaveClass(/ring-2/);
  await expect(card.getByText('Precisa de atenção', { exact: true })).toBeVisible();
  await expect(card.getByText(/resolvido/)).toBeVisible();
});

test('Análise não tem mais a aba Lançamentos', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/analise');
  const tabs = page.getByRole('navigation', { name: 'Tipo de análise' });
  await expect(tabs.getByRole('link', { name: 'Conversão' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Lançamentos' })).toHaveCount(0);
});
