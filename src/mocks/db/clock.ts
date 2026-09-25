/**
 * Relógio do mock. Em e2e, `localStorage['mock:fixedNow']` (ms ou ISO) congela o
 * "agora" — o histórico determinístico fica idêntico entre execuções.
 */
let fixedNow: number | null = readFixedNow();

function readFixedNow(): number | null {
  try {
    const raw = globalThis.localStorage?.getItem('mock:fixedNow');
    if (!raw) return null;
    const n = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function now(): number {
  return fixedNow ?? Date.now();
}

export function setFixedNow(value: number | null): void {
  fixedNow = value;
}
