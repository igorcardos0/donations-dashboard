import { expect, login, test } from './fixtures';

test('lançamentos: observação com marcos, monitor da página e alertas da página', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/analise');
  await page.getByRole('navigation', { name: 'Tipo de análise' }).getByRole('link', { name: 'Lançamentos' }).click();
  await expect(page).toHaveURL(/\/analise\/lancamentos/);
  await expect(page.getByRole('heading', { name: 'Em observação (1)' })).toBeVisible();

  const card = page.locator('app-launch-card', { hasText: 'doe.paws.example.org/inverno' });
  await expect(card.getByText(/Em observação · \d+ h restantes/)).toBeVisible();
  await expect(card.getByText('Página no ar', { exact: true })).toBeVisible();
  const steps = card.getByRole('list', { name: /Marcos da observação/ });
  await expect(steps.locator(':scope > li')).toHaveCount(4);
  await expect(steps.getByText('Marco de 6 h: atenção.')).toBeVisible();
  await expect(steps.getByText(/^Próximo, às \d{2}:\d{2}$/)).toBeVisible();
  await expect(card.getByText('Atrito na página (Clarity)')).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Encerrados' })).toBeVisible();
  await expect(page.locator('app-launch-card', { hasText: 'doar.paws.example.org/racao' }).getByText('Saudável', { exact: true })).toBeVisible();
});

test('monitorar lançamento: valida o endereço, recusa domínio desconhecido e encerra', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/analise/lancamentos');
  await page.getByRole('button', { name: 'Monitorar lançamento' }).click();
  const dialog = page.getByRole('dialog');
  const url = dialog.getByLabel('Endereço da página');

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

test('link do aviso (?id=) destaca o lançamento', async ({ page }) => {
  await login(page);
  await page.goto('/p/lar-dos-bigodes/analise/lancamentos?id=3');
  const card = page.locator('#lancamento-3');
  await expect(card).toHaveClass(/ring-2/);
  await expect(card.getByText('Precisa de atenção', { exact: true })).toBeVisible();
  await expect(card.getByText(/resolvido/)).toBeVisible();
});

test('interruptor: desliga o projeto, desliga tudo e volta a ligar', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/analise/lancamentos');
  const box = page.locator('app-sentinel-switch');
  await expect(box.getByText('Vigiando Abrigo Patas do Sol')).toBeVisible();

  // Desligar pede confirmação, e cancelar não muda nada.
  await box.getByRole('button', { name: 'Não vigiar este projeto' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(box.getByText('Vigiando Abrigo Patas do Sol')).toBeVisible();

  await box.getByRole('button', { name: 'Não vigiar este projeto' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Desligar' }).click();
  await expect(box.getByText('Abrigo Patas do Sol fora da vigilância')).toBeVisible();
  await expect(box.getByText('Os outros projetos continuam vigiados.', { exact: false })).toBeVisible();

  // Outro projeto segue vigiado: o interruptor é por projeto.
  await page.goto('/p/lar-dos-bigodes/analise/lancamentos');
  await expect(box.getByText('Vigiando Lar dos Bigodes')).toBeVisible();

  // Chave mestra: desligar tudo esconde o interruptor do projeto e avisa na tela.
  await box.getByRole('button', { name: 'Desligar tudo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Desligar' }).click();
  await expect(box.getByText('Sentinela desligada em todos os projetos')).toBeVisible();
  await expect(box.getByRole('button', { name: 'Vigiar este projeto' })).toBeHidden();
  await expect(page.getByText('A Sentinela está desligada', { exact: false })).toBeVisible();

  // Ligar de novo não pede confirmação.
  await box.getByRole('button', { name: 'Ligar a Sentinela' }).click();
  await expect(box.getByText('Vigiando Lar dos Bigodes')).toBeVisible();
});
