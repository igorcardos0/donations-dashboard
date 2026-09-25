/**
 * Fuso do DASHBOARD da Utmify (horas). Espelha a conta de anúncio: contas BR em
 * -3; contas americanas podem estar em -7. Não afeta o envio — só a janela do
 * "dia" para conferir números. Porta de lib/dashboard-timezones.ts.
 */
export const DASHBOARD_TZ_OPTIONS: { value: number; label: string }[] = [
  { value: -3, label: 'GMT-3 Brasília' },
  { value: -4, label: 'GMT-4' },
  { value: -5, label: 'GMT-5 Leste (EUA)' },
  { value: -6, label: 'GMT-6 Central (EUA)' },
  { value: -7, label: 'GMT-7 Montanha (EUA)' },
];

export function dashboardTzLabel(hours: number): string {
  return DASHBOARD_TZ_OPTIONS.find((o) => o.value === hours)?.label ?? `GMT${hours >= 0 ? '+' : ''}${hours}`;
}
