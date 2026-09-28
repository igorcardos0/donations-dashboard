import { expect, login, test } from './fixtures';

test('central de alertas: lista por urgência, filtra e reconhece', async ({ page }) => {
  await login(page);
  await page.goto('/alertas');

  const items = page.getByRole('listitem').filter({ has: page.getByText(/Crítico|Atenção|Resolvido|Visto|Silenciado/) });
  // Crítico primeiro, mesmo tendo sido aberto depois dos de atenção.
  await expect(items.first()).toContainText('Nenhum pagamento há 42 min');
  await expect(items.first()).toContainText('Crítico');
  await expect(items.first()).toContainText('Normal para este dia e horário: 6 a 10 pagos.');

  // Sem filtro de projeto, cada alerta diz de quem é.
  await expect(items.first()).toContainText('Abrigo Patas do Sol');
  // Recorte aparece quando existe.
  await expect(page.getByRole('listitem').filter({ hasText: 'sem envio para Utmify' })).toContainText('Envio para a Utmify');

  // Resolvidos não entram na lista de abertos.
  await expect(page.getByText('Página com problema')).toBeHidden();
  await page.getByRole('button', { name: 'Resolvidos' }).click();
  await expect(page).toHaveURL(/situacao=resolved/);
  await expect(page.getByText('Página com problema')).toBeVisible();
  await expect(page.getByText('Nenhum pagamento há 42 min')).toBeHidden();

  // Filtro por projeto entra na URL e recarrega.
  await page.getByRole('button', { name: 'Abertos' }).click();
  await page.getByLabel('Projeto', { exact: true }).selectOption('lar-dos-bigodes');
  await expect(page).toHaveURL(/projeto=lar-dos-bigodes/);
  await expect(page.getByText('Nenhum pagamento há 42 min')).toBeHidden();

  // Filtro por tipo de problema é local (não recarrega).
  await page.getByLabel('Projeto', { exact: true }).selectOption('');
  await page.getByLabel('Tipo de problema').selectOption('pagamentos_parados');
  await expect(page.getByText('Nenhum pagamento há 42 min')).toBeVisible();
  await expect(page.getByText('sem envio para Utmify')).toBeHidden();

  // Reconhecer troca o selo e o botão desaparece.
  const critical = page.getByRole('listitem').filter({ hasText: 'Nenhum pagamento há 42 min' });
  await critical.getByRole('button', { name: 'Vi' }).click();
  await expect(page.getByText('Alerta marcado como visto')).toBeVisible();
  await expect(critical).toContainText('Visto');
  await expect(critical).toContainText('visto por admin@demo.local');
  await expect(critical.getByRole('button', { name: 'Vi' })).toBeHidden();
});

test('central: silenciar por 6 h e o link do lançamento', async ({ page }) => {
  await login(page);
  await page.goto('/alertas?projeto=patas-do-sol');

  const friction = page.getByRole('listitem').filter({ hasText: 'erros de JavaScript' });
  await friction.getByRole('button', { name: /Silenciar .* por 6 horas/ }).click();
  await expect(page.getByText('Silenciado por 6 h')).toBeVisible();
  await expect(friction).toContainText('Silenciado');
  await expect(friction).toContainText('silenciado até');

  // Alerta de lançamento leva à aba Lançamentos de Alertas com o ?id=.
  await friction.getByRole('link', { name: 'Ver o lançamento' }).click();
  await expect(page).toHaveURL(/\/alertas\/lancamentos\?.*id=1/);
  await expect(page.locator('#lancamento-1')).toHaveClass(/ring-2/);
});

test('alerta encerrado sem normalizar mostra o motivo, não "Resolvido"', async ({ page }) => {
  await login(page);
  await page.goto('/alertas?situacao=resolved&projeto=lar-dos-bigodes');
  const closed = page.getByRole('listitem').filter({ hasText: 'Ticket médio da última hora' });
  await expect(closed).toContainText('Encerrado');
  await expect(closed).toContainText('sem campanha no ar');
  await expect(page.getByRole('listitem').filter({ hasText: 'Página com problema' })).toContainText('Resolvido');
});

test('sino, farol e faixa de crítico acompanham a Central', async ({ page }) => {
  await login(page);
  await page.goto('/p/patas-do-sol/visao-geral');

  // Sino com o total de abertos (2 de atenção + 1 crítico em patas, nenhum em lar).
  const bell = page.getByRole('link', { name: /^Alertas —/ });
  await expect(bell).toHaveAccessibleName('Alertas — 3 abertos');

  // Faixa de crítico no projeto atual, com caminho para a Central.
  const banner = page.getByRole('status').filter({ hasText: 'crítico' });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole('link', { name: 'Ver na Central de alertas' })).toBeVisible();

  // Farol no cabeçalho da Visão geral.
  await expect(page.locator('app-sentinel-beacon').first()).toContainText('3 alertas');

  // Projeto sem alerta aberto: sem faixa, farol verde.
  await page.goto('/p/lar-dos-bigodes/visao-geral');
  await expect(page.getByRole('status').filter({ hasText: 'crítico' })).toBeHidden();
  await expect(page.locator('app-sentinel-beacon').first()).toContainText('Sem alertas');
});

test('com a Sentinela desligada, a Central explica e o sino não conta', async ({ page }) => {
  await login(page);
  await page.goto('/alertas/vigiar');
  await page.locator('app-watch-master').getByRole('button', { name: 'Desligar tudo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Desligar' }).click();
  // Espera o efeito antes de navegar: o sino é o mesmo store da Central.
  await expect(page.locator('app-watch-master')).toContainText('Desligada em todos os projetos');
  await expect(page.getByRole('link', { name: /^Alertas —/ })).toHaveAccessibleName('Alertas — a Sentinela está desligada');

  await page.goto('/alertas');
  await expect(page.getByRole('note').filter({ hasText: 'A Sentinela está' })).toContainText('nada está sendo vigiado agora');
  await expect(page.getByRole('link', { name: /^Alertas —/ })).toHaveAccessibleName('Alertas — a Sentinela está desligada');
  await expect(page.getByRole('status').filter({ hasText: 'crítico' })).toBeHidden();
});
