import { expect, login, test } from './fixtures';

test('O que vigiar: situação dos projetos, desliga um alerta e volta ao recomendado', async ({ page }) => {
  await login(page);
  await page.goto('/alertas');
  await page.getByRole('navigation', { name: 'Alertas e monitoramento' }).getByRole('link', { name: 'O que vigiar' }).click();
  await expect(page).toHaveURL(/\/alertas\/vigiar/);

  const master = page.locator('app-watch-master');
  await expect(master).toContainText('Ligada');
  await expect(master).toContainText(/Vigiando \d+ de \d+ projetos agora · 1 pausado sem campanha no ar/);

  // Sem campanha no ar, o projeto fica pausado (a opção vem ligada por padrão).
  await expect(page.locator('app-watch-project', { hasText: 'Lar dos Bigodes' })).toContainText('Pausado: sem campanha no ar');

  const patas = page.locator('app-watch-project', { hasText: 'Abrigo Patas do Sol' });
  await expect(patas).toContainText('Vigiando');
  await expect(patas).toContainText('6 no Telegram · 6 só no painel');
  await patas.getByRole('button', { name: 'Escolher o que vigiar em Abrigo Patas do Sol' }).click();
  await expect(patas.getByText(/Campanha no ar: \d+ checkouts de campanha nas últimas 3 h\./)).toBeVisible();

  // Desligar pede confirmação, porque encerra os alertas abertos disso.
  await patas.getByRole('group', { name: 'Envio para Utmify/Meta falhando' }).getByRole('button', { name: 'Desligado' }).click();
  await expect(patas.getByText('Recomendado: Telegram.')).toBeVisible();
  await patas.getByRole('button', { name: 'Salvar' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Envio para Utmify/Meta falhando: deixa de ser vigiado em Abrigo Patas do Sol');
  await confirm.getByRole('button', { name: 'Desligar e salvar' }).click();
  await expect(page.getByText('Alterações salvas')).toBeVisible();
  await expect(patas).toContainText('Personalizado');
  await expect(patas).toContainText('5 no Telegram · 6 só no painel · 1 desligado');

  // O alerta aberto de envio foi encerrado: o sino conta um a menos.
  await expect(page.getByRole('link', { name: /^Alertas —/ })).toHaveAccessibleName('Alertas — 2 abertos');
  await page.goto('/alertas?situacao=resolved&projeto=patas-do-sol');
  const closed = page.getByRole('listitem').filter({ hasText: 'sem envio para Utmify' });
  await expect(closed).toContainText('Encerrado');
  await expect(closed).toContainText('tipo de alerta desligado');

  // Voltar ao recomendado não desliga nada: salva sem perguntar.
  await page.goto('/alertas/vigiar?projeto=patas-do-sol');
  await patas.getByRole('button', { name: 'Voltar ao recomendado' }).click();
  await patas.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Alterações salvas')).toBeVisible();
  await expect(patas).not.toContainText('Personalizado');
  await expect(patas).toContainText('6 no Telegram · 6 só no painel');
});

test('parar de vigiar um projeto encerra os alertas abertos dele', async ({ page }) => {
  await login(page);
  await page.goto('/alertas/vigiar?projeto=patas-do-sol');
  const patas = page.locator('app-watch-project', { hasText: 'Abrigo Patas do Sol' });
  await patas.getByRole('switch', { name: 'Vigiar este projeto' }).click();

  // Cancelar não salva nada.
  await patas.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(patas).toContainText('Vigiando');

  await patas.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Parar de vigiar' }).click();
  await expect(patas).toContainText('Fora da vigilância');
  await expect(page.getByRole('link', { name: /^Alertas —/ })).toHaveAccessibleName('Alertas — nenhum aberto');
  await expect(page.locator('app-watch-master')).toContainText(/1 pausado sem campanha no ar/);
});

test('chave mestra: horário silencioso e erros da API (admin)', async ({ page }) => {
  await login(page);
  await page.goto('/alertas/vigiar');
  const master = page.locator('app-watch-master');

  await master.getByLabel('Horário silencioso do Telegram').selectOption('23:00-07:00');
  await expect(page.getByText('Horário silencioso: das 23h às 7h')).toBeVisible();
  await master.getByRole('group', { name: 'Erros na API do backend' }).getByRole('button', { name: 'Painel' }).click();
  await expect(page.getByText('Erros na API: painel')).toBeVisible();

  // Gravado no servidor: volta igual depois de recarregar.
  await page.reload();
  await expect(master.getByLabel('Horário silencioso do Telegram')).toHaveValue('23:00-07:00');
  await expect(master.getByRole('group', { name: 'Erros na API do backend' }).getByRole('button', { name: 'Painel' })).toHaveAttribute('aria-pressed', 'true');

  // Desligar tudo e ligar de novo (ligar não pede confirmação).
  await master.getByRole('button', { name: 'Desligar tudo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Desligar' }).click();
  await expect(master).toContainText('Desligada em todos os projetos');
  await expect(page.locator('app-watch-project', { hasText: 'Abrigo Patas do Sol' })).toContainText('Sentinela desligada');
  await master.getByRole('button', { name: 'Ligar a Sentinela' }).click();
  await expect(master).toContainText('Ligada');
});

test('alteração não salva pergunta antes de sair da aba', async ({ page }) => {
  await login(page);
  await page.goto('/alertas/vigiar?projeto=patas-do-sol');
  const patas = page.locator('app-watch-project', { hasText: 'Abrigo Patas do Sol' });
  await patas.getByRole('group', { name: 'Valor fora do normal' }).getByRole('button', { name: 'Telegram' }).click();

  await page.getByRole('navigation', { name: 'Alertas e monitoramento' }).getByRole('link', { name: 'Alertas' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Descartar alterações?');
  await confirm.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page).toHaveURL(/\/alertas\/vigiar/);

  await patas.getByRole('button', { name: 'Descartar' }).click();
  await page.getByRole('navigation', { name: 'Alertas e monitoramento' }).getByRole('link', { name: 'Alertas' }).click();
  await expect(page).toHaveURL(/\/alertas(\?|$)/);
});
