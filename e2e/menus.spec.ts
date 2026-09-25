import { expect, login, test } from './fixtures';

test('paleta: doador buscado fica ativo e o Enter abre o doador (não um item escondido)', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes');
  await page.getByRole('button', { name: /Buscar ou ir para/ }).click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('combobox', { name: 'Buscar página, projeto ou doador…' });
  await expect(dialog.getByText('Nada encontrado.')).toHaveCount(0);
  await input.pressSequentially('maria', { delay: 40 });
  await expect(dialog.getByText(/^Doadores em/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/[?&]lead=/);
});

test('paleta: "Nada encontrado." só quando nada casa', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/visao-geral');
  await page.getByRole('button', { name: /Buscar ou ir para/ }).click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('combobox', { name: 'Buscar página, projeto ou doador…' });
  await input.fill('zzqq');
  await expect(dialog.getByText('Nada encontrado.')).toBeVisible();
  await input.fill('equipe');
  await expect(dialog.getByText('Nada encontrado.')).toHaveCount(0);
});

test('seletor de projeto: sem aviso de vazio com a lista cheia', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/visao-geral');
  await page.getByRole('button', { name: 'Trocar de projeto' }).click();
  await expect(page.getByText('Nenhum projeto encontrado.')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Buscar projeto…' }).fill('zzqq');
  await expect(page.getByText('Nenhum projeto encontrado.')).toBeVisible();
});

test('filtros: o select "Como identificamos" mostra o filtro ativo da URL', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/doacoes?ident=first_name');
  await page.getByRole('button', { name: /^Filtros/ }).click();
  const select = page.getByLabel('Como identificamos o pagamento');
  await expect(select).toHaveValue('first_name');
  await expect(page.locator('#f-match-hint')).toBeVisible();
});

test('conversão: campanha da URL sem leads no período continua no seletor', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/analise/conversao?camp=CAMPANHA_ANTIGA_XYZ');
  const select = page.getByLabel('Campanha');
  await expect(select).toHaveValue('CAMPANHA_ANTIGA_XYZ');
  await expect(select.locator('option:checked')).toHaveText(/sem leads no período/);
});
