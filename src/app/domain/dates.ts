/**
 * Datas e fusos.
 *
 * O banco grava `data`, `paidAt`, `updatedAt` e `*SentAt` como HORA DE PAREDE de
 * São Paulo, serializada como ISO com "Z" (ex.: "2026-09-22T14:30:00.000Z" = 14:30
 * em SP). Por isso esses campos são formatados com timeZone "UTC" — para mostrar
 * os dígitos crus. Já `funnelEvents[].ts` é um instante UTC real e é convertido
 * para America/Sao_Paulo.
 *
 * Toda a aritmética de calendário aqui usa Date com getters UTC sobre a hora de
 * parede de SP (offset fixo -3, o mesmo que o backend assume), então o resultado
 * não depende do fuso do navegador.
 */

export const SP_OFFSET_HOURS = -3;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const pad = (n: number, size = 2) => String(n).padStart(size, '0');

/** "Relógio de parede" de SP para um instante, como Date lido com getters UTC. */
export function spWall(instantMs: number): Date {
  return new Date(instantMs + SP_OFFSET_HOURS * HOUR_MS);
}

/** Instante real (ms) de uma hora de parede de SP. Aceita 'YYYY-MM-DD', 'YYYY-MM-DD HH:mm:ss' ou ISO. */
export function wallToInstant(wall: string): number {
  return parseWall(wall).getTime() - SP_OFFSET_HOURS * HOUR_MS;
}

/** Interpreta uma hora de parede como Date de getters UTC. */
export function parseWall(wall: string): Date {
  const s = wall.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T00:00:00Z`);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return new Date(`${s.replace(' ', 'T')}${s.length === 16 ? ':00' : ''}Z`);
  }
  return new Date(s);
}

export function ymd(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function ymdHms(d: Date): string {
  return `${ymd(d)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** Hora de parede no formato ISO usado pelo backend ("...Z"). */
export function wallIso(d: Date): string {
  return d.toISOString();
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

export function addHours(d: Date, hours: number): Date {
  return new Date(d.getTime() + hours * HOUR_MS);
}

export function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function todaySp(nowMs: number): string {
  return ymd(spWall(nowMs));
}

const wallFormatters = {
  datetime: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }),
  datetimeSeconds: new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'UTC',
  }),
  date: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' }),
  dayMonth: new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' }),
  time: new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }),
  compact: new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }),
};

export type WallFormat = keyof typeof wallFormatters;

/** Formata uma hora de parede de SP (campos `data`, `paidAt`...) sem converter fuso. */
export function formatWall(value: string | null | undefined, style: WallFormat = 'datetime'): string {
  if (!value) return '—';
  const d = parseWall(value);
  if (Number.isNaN(d.getTime())) return value;
  return wallFormatters[style].format(d).replace('.', '');
}

const instantSp = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'America/Sao_Paulo',
});
const instantSpTime = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** Formata um instante UTC real (ex.: `funnelEvents[].ts`) no fuso de SP. */
export function formatInstantSp(value: string | null | undefined, timeOnly = false): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return (timeOnly ? instantSpTime : instantSp).format(d);
}

/** "agora", "há 2 min", "há 3 h", "há 2 dias". */
export function relativeTime(instantMs: number, nowMs: number): string {
  const diff = Math.max(0, nowMs - instantMs);
  const s = Math.floor(diff / 1000);
  if (s < 10) return 'agora';
  if (s < 60) return `há ${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'há 1 dia' : `há ${d} dias`;
}

/** Tempo relativo a partir de uma hora de parede de SP. */
export function relativeFromWall(wall: string | null | undefined, nowMs: number): string {
  if (!wall) return '—';
  return relativeTime(wallToInstant(wall), nowMs);
}
