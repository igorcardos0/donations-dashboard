import { type Page, expect, test as base } from '@playwright/test';

/**
 * Cada teste começa com o ambiente demo limpo, simulador desligado e sem
 * latência — resultados estáveis.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e:init')) return;
      sessionStorage.setItem('e2e:init', '1');
      localStorage.clear();
      localStorage.setItem('sosmock:v1', JSON.stringify({ version: 1, settings: { simulatorOn: false, latency: 'none', errorRate: 0 } }));
    });
    await use(page);
  },
});

export async function login(page: Page, email = 'admin@demo.local'): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill('Demo@2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).not.toHaveURL(/\/entrar/);
}

export { expect };
