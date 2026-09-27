import { expect, login, test } from './fixtures';

test('visão geral: checkouts que mais convertem, com sugestões e comparação com a região', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/visao-geral?p=last30');
  const card = page.getByRole('region', { name: 'Checkouts que mais convertem' });
  await expect(card.getByRole('heading', { name: 'Checkouts que mais convertem' })).toBeVisible();
  const table = card.getByRole('table', { name: 'Checkouts por conversão' });
  await expect(table.getByRole('row').nth(1)).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'vs projetos do Brasil' })).toBeVisible();
  await expect(card.getByRole('list', { name: 'Sugestões' }).getByText(/é o checkout que mais converte/)).toBeVisible();
});

test('projeto dos EUA compara com os projetos dos EUA', async ({ page }) => {
  await login(page);
  await page.goto('/p/kind-paws/visao-geral?p=last30');
  const card = page.getByRole('region', { name: 'Checkouts que mais convertem' });
  await expect(card.getByRole('columnheader', { name: 'vs projetos dos EUA' })).toBeVisible();
});

test('meio de pagamento em cada checkout: o que mais converte e Stripe/PayPal nos pagos do cartão', async ({ page }) => {
  await login(page);
  await page.goto('/p/kind-paws/visao-geral?p=last30');
  const card = page.getByRole('region', { name: 'Checkouts que mais convertem' });
  await expect(card.getByRole('heading', { name: 'Meio de pagamento em cada checkout' })).toBeVisible();
  const block = card.getByRole('region', { name: /^Meios de pagamento em / }).first();
  await expect(block.getByText(/Cartão/).first()).toBeVisible();
  await expect(card.getByText(/Pagos: (Stripe|PayPal) \d+/).first()).toBeVisible();
});
