import { SP_OFFSET_HOURS, addDays, addHours, parseWall, spWall, startOfDay, ymd, ymdHms } from './dates';

/**
 * Períodos do seletor. Calculados no fuso de SP (o mesmo da coluna `data`),
 * independentemente do fuso do navegador — o Next usava o relógio local.
 */
export type PeriodKey =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'thisMonth'
  | 'lastMonth'
  | 'max'
  | 'custom';

export const PERIOD_OPTIONS: { value: PeriodKey; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'yesterday', label: 'Ontem' },
  { value: 'last7', label: 'Últimos 7 dias' },
  { value: 'last30', label: 'Últimos 30 dias' },
  { value: 'thisMonth', label: 'Este mês' },
  { value: 'lastMonth', label: 'Mês passado' },
  { value: 'max', label: 'Todo o período' },
  { value: 'custom', label: 'Personalizado' },
];

export const PERIOD_KEYS = PERIOD_OPTIONS.map((o) => o.value);

export function periodLabel(key: PeriodKey): string {
  return PERIOD_OPTIONS.find((o) => o.value === key)?.label ?? key;
}

/** Intervalo de dias (YYYY-MM-DD, inclusivo). */
export type DayRange = { from: string; to: string };

/** Janela com hora ('YYYY-MM-DD HH:mm:ss' ou 'YYYY-MM-DD'), enviada em dataFrom/dataTo. */
export type WallWindow = { from: string; to: string };

export function periodRange(
  period: PeriodKey,
  nowMs: number,
  custom?: { from: string | null; to: string | null },
): DayRange | null {
  const today = startOfDay(spWall(nowMs));
  switch (period) {
    case 'today':
      return { from: ymd(today), to: ymd(today) };
    case 'yesterday': {
      const d = addDays(today, -1);
      return { from: ymd(d), to: ymd(d) };
    }
    case 'last7':
      return { from: ymd(addDays(today, -6)), to: ymd(today) };
    case 'last30':
      return { from: ymd(addDays(today, -29)), to: ymd(today) };
    case 'thisMonth':
      return {
        from: ymd(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))),
        to: ymd(today),
      };
    case 'lastMonth': {
      const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
      const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
      return { from: ymd(start), to: ymd(end) };
    }
    case 'custom': {
      if (!custom?.from && !custom?.to) return null;
      const from = custom.from ?? custom.to!;
      const to = custom.to ?? custom.from!;
      return from <= to ? { from, to } : { from: to, to: from };
    }
    case 'max':
    default:
      return null;
  }
}

/**
 * Traduz um intervalo de dias DO DASHBOARD DA UTMIFY (no fuso da conta de anúncio)
 * para a hora de parede de SP gravada em `data`.
 * Ex.: dashboard GMT-7, dia 16/07 → "2026-07-16 04:00:00" até "2026-07-17 03:59:59".
 * Porta de records-table.tsx (dashboardWindow).
 */
export function dashboardWindow(range: DayRange, dashboardOffsetHours: number): WallWindow {
  const shift = SP_OFFSET_HOURS - dashboardOffsetHours;
  const from = addHours(parseWall(`${range.from} 00:00:00`), shift);
  const to = addHours(parseWall(`${range.to} 23:59:59`), shift);
  return { from: ymdHms(from), to: ymdHms(to) };
}

/** Janela efetiva enviada ao backend (com ou sem ajuste de fuso da Utmify). */
export function effectiveWindow(range: DayRange | null, utmifyOffset: number | null): WallWindow | null {
  if (!range) return null;
  if (utmifyOffset == null || utmifyOffset === SP_OFFSET_HOURS) return { from: range.from, to: range.to };
  return dashboardWindow(range, utmifyOffset);
}

/**
 * Janela anterior comparável, para o delta dos indicadores. Recebe a janela
 * EFETIVA (já com o ajuste de fuso da Utmify, se houver):
 * - Hoje → ontem até o mesmo horário ("vs ontem no mesmo horário").
 * - Ontem → anteontem. Últimos N dias → os N dias anteriores.
 * - Este mês → mês passado até o mesmo dia. Mês passado → o mês anterior.
 * - Todo o período → sem comparação.
 */
export function previousWindow(
  win: WallWindow,
  period: PeriodKey,
  nowMs: number,
): { window: WallWindow; label: string } | null {
  if (period === 'max') return null;
  const from = parseWall(win.from.length === 10 ? `${win.from} 00:00:00` : win.from);
  let to = parseWall(win.to.length === 10 ? `${win.to} 23:59:59` : win.to);
  const nowWall = spWall(nowMs);
  if (to.getTime() > nowWall.getTime()) to = nowWall;
  const minusMonth = (d: Date) =>
    new Date(
      Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth() - 1,
        Math.min(d.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)).getUTCDate()),
        d.getUTCHours(),
        d.getUTCMinutes(),
        d.getUTCSeconds(),
      ),
    );
  let pf: Date;
  let pt: Date;
  if (period === 'thisMonth' || period === 'lastMonth') {
    pf = minusMonth(from);
    pt = period === 'lastMonth' ? addDays(new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)), -1) : minusMonth(to);
    if (period === 'lastMonth') pt = new Date(pt.getTime() + (23 * 3600 + 59 * 60 + 59) * 1000);
  } else {
    const len = period === 'today' || period === 'yesterday' ? 86_400_000 : to.getTime() - from.getTime() + 1000;
    pf = new Date(from.getTime() - len);
    pt = new Date(to.getTime() - len);
  }
  const labels: Record<PeriodKey, string> = {
    today: 'vs ontem no mesmo horário',
    yesterday: 'vs anteontem',
    last7: 'vs 7 dias anteriores',
    last30: 'vs 30 dias anteriores',
    thisMonth: 'vs mesmo período do mês passado',
    lastMonth: 'vs mês anterior',
    custom: 'vs período anterior',
    max: '',
  };
  return { window: { from: ymdHms(pf), to: ymdHms(pt) }, label: labels[period] };
}

/** Granularidade da série temporal para o período. */
export function bucketFor(range: DayRange | null): 'hour' | 'day' {
  if (!range) return 'day';
  return range.from === range.to ? 'hour' : 'day';
}
