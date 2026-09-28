import AxeBuilder from '@axe-core/playwright';
import { expect, login, test } from './fixtures';

/**
 * App instalável: "Instalar o app" no menu do usuário. No iPhone não há convite
 * do navegador, então aparece o passo a passo; no Chrome/Edge/Android, o
 * convite nativo. O service worker em si só existe no build de produção.
 */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

test.describe('no iPhone', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 } });

  test('mostra o passo a passo de "Adicionar à Tela de Início"', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await login(page);
    await page.getByRole('button', { name: 'Menu do usuário' }).click();
    await page.getByRole('menuitem', { name: 'Instalar o app' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Instalar o Painel SOS' })).toBeVisible();
    await expect(dialog).toContainText('Adicionar à Tela de Início');
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations.map((v) => `${v.id} — ${v.help}`)).toEqual([]);
    await dialog.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialog).toBeHidden();
  });
});

test('no Chrome, "Instalar o app" abre o convite do navegador', async ({ page }) => {
  await login(page);
  // O navegador manda o convite quando o painel pode ser instalado; aqui, um convite de mentira.
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => void ((window as unknown as { __prompted: boolean }).__prompted = true),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(e);
  });
  await page.getByRole('button', { name: 'Menu do usuário' }).click();
  await page.getByRole('menuitem', { name: 'Instalar o app' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __prompted?: boolean }).__prompted)).toBe(true);
});
