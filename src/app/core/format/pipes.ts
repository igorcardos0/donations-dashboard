import { Pipe, type PipeTransform } from '@angular/core';
import { type WallFormat, formatInstantSp, formatWall, relativeTime, wallToInstant } from '@domain/dates';
import { formatCents, formatInt, formatMoney, formatPct } from '@domain/money';

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: number | string | null | undefined, currency?: string | null): string {
    const n = typeof value === 'string' ? Number(value) : value;
    return formatMoney(n ?? null, currency);
  }
}

@Pipe({ name: 'cents' })
export class CentsPipe implements PipeTransform {
  transform(value: number | null | undefined, currency?: string | null): string {
    return formatCents(value, currency);
  }
}

@Pipe({ name: 'int' })
export class IntPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatInt(value);
  }
}

@Pipe({ name: 'pct' })
export class PctPipe implements PipeTransform {
  transform(value: number | null | undefined, digits = 1): string {
    return formatPct(value, digits);
  }
}

/** Hora de parede de SP (data, paidAt, updatedAt, *SentAt) — sem conversão. */
@Pipe({ name: 'wall' })
export class WallPipe implements PipeTransform {
  transform(value: string | null | undefined, style: WallFormat = 'datetime'): string {
    return formatWall(value, style);
  }
}

/** Instante UTC real (funnelEvents[].ts) no fuso de SP. */
@Pipe({ name: 'instantSp' })
export class InstantSpPipe implements PipeTransform {
  transform(value: string | null | undefined, timeOnly = false): string {
    return formatInstantSp(value, timeOnly);
  }
}

/** "há 3 min" a partir de uma hora de parede; passe o `now` do LiveService para atualizar. */
@Pipe({ name: 'ago' })
export class AgoPipe implements PipeTransform {
  transform(value: string | null | undefined, now: number): string {
    return value ? relativeTime(wallToInstant(value), now) : '—';
  }
}

export const FORMAT_PIPES = [MoneyPipe, CentsPipe, IntPipe, PctPipe, WallPipe, InstantSpPipe, AgoPipe] as const;
