import { expect, login, test } from './fixtures';

test('salvar por seção com aviso de alterações não salvas', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/configuracoes');
  await expect(page).toHaveURL(/configuracoes\/geral/);
  const name = page.getByLabel('Nome do projeto');
  await name.fill('Abrigo Patas do Sol II');
  await expect(page.getByText('Alterações não salvas')).toBeVisible();

  // Sair com alterações pede confirmação.
  await page.getByRole('link', { name: 'Contato e site' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Descartar alterações?');
  await page.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page).toHaveURL(/configuracoes\/geral/);

  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Alterações salvas')).toBeVisible();
  await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Nome do projeto')).toHaveValue('Abrigo Patas do Sol II');

  // Nome vazio não salva e mostra o erro no campo.
  await page.getByLabel('Nome do projeto').fill('');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Informe o nome do projeto.')).toBeVisible();
  await expect(page.getByLabel('Nome do projeto')).toBeFocused();
});

test('herança visível: cenário mostra de onde vem cada valor', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/configuracoes/rastreamento');
  const direct = page.getByRole('region', { name: 'Cenário: Pix direto' });
  await expect(direct.getByText('Herdado de Checkout', { exact: true }).first()).toBeVisible();

  await page.getByLabel('Plataforma na Utmify').first().fill('Plataforma Nova');
  await expect(direct.getByText('Plataforma Nova').first()).toBeVisible();

  // Valor próprio no cenário vence o do projeto.
  await direct.getByLabel('Nome base do produto').fill('SOS Pix');
  await expect(direct.getByText('SOS Pix R$ {valor} Pix Direto')).toBeVisible();
});

test('por página: mostra o que será apagado antes de salvar', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/configuracoes/rastreamento/paginas');
  await expect(page.getByRole('heading', { name: '/resgate-luna' })).toBeVisible();
  await page.getByRole('button', { name: 'Remover configuração de /resgate-luna' }).click();
  await page.getByRole('button', { name: 'Salvar páginas' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('/resgate-luna');
  await expect(dialog).toContainText('voltam a usar o cenário Checkout');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Páginas salvas')).toBeVisible();
  await expect(page.getByText('Nenhuma página com configuração própria')).toBeVisible();
});

test('assistente cria o projeto e abre Pagamentos com as URLs', async ({ page }) => {
  await login(page);
  await page.goto('/projetos');
  await page.getByRole('link', { name: 'Novo projeto' }).click();
  await page.getByLabel('Nome do projeto').fill('Abrigo Teste E2E');
  await expect(page.getByLabel('Identificador')).toHaveValue('abrigo-teste-e2e');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Pagamento' })).toBeFocused();
  await page.getByText('Woovi', { exact: true }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('ABRIGO_TESTE_E2E · ABRIGO')).toBeVisible();
  await page.getByRole('button', { name: 'Criar projeto' }).click();

  await expect(page).toHaveURL(/\/p\/abrigo-teste-e2e\/configuracoes\/pagamentos\?novo=1/);
  await expect(page.getByText('Projeto criado.')).toBeVisible();
  await expect(page.getByText('/api/wh/infopago/direct/abrigo-teste-e2e')).toBeVisible();
  await expect(page.getByText('/api/wh/woovi/direct')).toBeVisible();
});

test('identificador repetido é barrado no primeiro passo', async ({ page }) => {
  await login(page);
  await page.goto('/projetos/novo');
  await page.getByLabel('Nome do projeto').fill('Daniel');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('Já existe um projeto com esse identificador.')).toBeVisible();
  await expect(page.getByLabel('Identificador')).toBeFocused();
});

test('excluir exige digitar o identificador', async ({ page }) => {
  await login(page);
  await page.goto('/p/recanto-verde/configuracoes/avancado');
  await page.getByRole('button', { name: 'Excluir projeto…' }).click();
  const dialog = page.getByRole('alertdialog');
  const confirm = dialog.getByRole('button', { name: 'Excluir projeto' });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox').fill('recanto-verde');
  await confirm.click();
  await expect(page).toHaveURL(/\/projetos$/);
  await expect(page.getByText('Santuário Recanto Verde')).toHaveCount(0);
});

test('sem abrigos.edit a tela é somente leitura', async ({ page }) => {
  await login(page, 'operador@demo.local');
  await page.goto('/p/patas-do-sol/configuracoes/geral');
  await expect(page.getByText('Somente leitura')).toBeVisible();
  await expect(page.getByLabel('Nome do projeto')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(0);
  await page.goto('/p/patas-do-sol/configuracoes/avancado');
  await expect(page.getByRole('button', { name: 'Excluir projeto…' })).toHaveCount(0);
});

test('trocar de projeto com alterações não salvas pergunta antes', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/configuracoes/geral');
  await page.getByLabel('Nome do projeto').fill('Nome em edição');
  await page.getByRole('button', { name: 'Trocar de projeto' }).click();
  await page.getByRole('option', { name: /Lar dos Bigodes/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Descartar alterações?');
  await page.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page).toHaveURL(/\/p\/patas-do-sol\/configuracoes\/geral/);
  await expect(page.getByLabel('Nome do projeto')).toHaveValue('Nome em edição');

  await page.getByRole('button', { name: 'Trocar de projeto' }).click();
  await page.getByRole('option', { name: /Lar dos Bigodes/ }).click();
  await page.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page).toHaveURL(/\/p\/lar-dos-bigodes\/configuracoes\/geral/);
  await expect(page.getByLabel('Nome do projeto')).toHaveValue('Lar dos Bigodes');
});
