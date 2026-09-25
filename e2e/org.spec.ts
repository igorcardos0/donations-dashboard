import { expect, login, test } from './fixtures';

test('tokens: "Usado por" e criar token', async ({ page }) => {
  await login(page);
  await page.goto('/integracoes/utmify');
  const row = page.getByRole('row', { name: /SOS Animal Help — principal/ });
  await expect(row.getByRole('link', { name: 'Abrigo Patas do Sol' })).toBeVisible();
  // "Usado por" vindo do servidor inclui as configurações por página.
  await expect(row).toContainText('Página /resgate-luna');
  await page.getByRole('button', { name: 'Novo token' }).click();
  await page.getByLabel('Apelido').fill('Conta teste');
  await page.getByLabel('Token').fill('curto');
  await page.getByRole('button', { name: 'Criar token' }).click();
  await expect(page.getByText('Token muito curto — verifique o token da Utmify.')).toBeVisible();
  await page.getByLabel('Token').fill('utm_live_teste_1234567890');
  await page.getByRole('button', { name: 'Criar token' }).click();
  await expect(page.getByRole('row', { name: /Conta teste/ })).toContainText('Nenhum projeto');
});

test('pixels: simulador segue a regra do CAPI e editar mantém as palavras-chave', async ({ page }) => {
  await login(page);
  await page.goto('/integracoes/pixels');
  await page.getByLabel('Grupo').selectOption('PATAS_DO_SOL');
  const utm = page.getByLabel('utm_campaign');
  const result = page.getByTestId('sim-result');
  await utm.fill('RESGATE luna CBO 12');
  await expect(result).toContainText('Vai só para o pixel 1029384756102938');
  await utm.fill('organico');
  await expect(result).toContainText('Nenhuma palavra-chave contida: vai para todos');
  await utm.fill('');
  await expect(result).toContainText('Sem utm_campaign');

  await page.getByRole('button', { name: 'Editar pixel 1029384756102938' }).click();
  await expect(page.getByLabel('Access token')).not.toHaveValue('');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Pixel salvo')).toBeVisible();
  await expect(page.getByText('contém LUNA')).toBeVisible();
});

test('equipe: novo usuário já abre o acesso; último admin é protegido', async ({ page }) => {
  await login(page);
  await page.goto('/equipe');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  await page.getByLabel('E-mail').fill('nova@demo.local');
  await page.getByLabel('Nome').fill('Nova Pessoa');
  await page.getByLabel('Senha inicial').fill('Forte@2026');
  await page.getByRole('button', { name: 'Criar usuário' }).click();
  const access = page.getByRole('dialog');
  await expect(access).toContainText('Acesso de Nova Pessoa');
  await access.getByLabel('Ver doações').check();
  await access.getByLabel('Abrigo Patas do Sol').check();
  await access.getByRole('button', { name: 'Salvar acesso' }).click();
  await expect(page.getByRole('row', { name: /Nova Pessoa/ })).toContainText('1 permissão');
  await expect(page.getByRole('row', { name: /Nova Pessoa/ })).toContainText('Abrigo Patas do Sol');

  await page.getByRole('button', { name: 'Ações para admin@demo.local' }).click();
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('switch', { name: 'Ativo', exact: true }).click();
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('último administrador ativo')).toBeVisible();
});

test('notas: criar, editar e excluir', async ({ page }) => {
  await login(page, 'notas@demo.local');
  await page.goto('/notas');
  await page.getByRole('button', { name: 'Nova nota' }).click();
  await page.getByLabel('Título').fill('Fechamento do mês');
  await page.getByLabel('Conteúdo').fill('Conferir o extrato.');
  await page.getByRole('button', { name: 'Criar nota' }).click();
  await expect(page).toHaveURL(/nota=fechamento-do-mes/);
  await page.getByLabel('Conteúdo').fill('Conferir o extrato e a Utmify.');
  await expect(page.getByText('Alterações não salvas')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Nota salva')).toBeVisible();
  await page.getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByRole('navigation', { name: 'Notas' })).not.toContainText('Fechamento do mês');
});

test('minha conta: troca de senha valida força e confirmação', async ({ page }) => {
  await login(page, 'operador@demo.local');
  await page.goto('/conta');
  await page.getByLabel('Nova senha', { exact: true }).fill('fraca');
  await page.getByLabel('Repita a nova senha').fill('fraca');
  await page.getByRole('button', { name: 'Trocar senha' }).click();
  await expect(page.getByText('Inclua uma letra maiúscula.').first()).toBeVisible();
  await page.getByLabel('Nova senha', { exact: true }).fill('Nova@2026x');
  await page.getByLabel('Repita a nova senha').fill('Nova@2026x');
  await page.getByRole('button', { name: 'Trocar senha' }).click();
  await expect(page.getByText('Senha alterada')).toBeVisible();
});
