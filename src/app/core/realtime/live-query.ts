import { DestroyRef, type Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  type Observable,
  Subject,
  catchError,
  concat,
  debounceTime,
  defer,
  distinctUntilChanged,
  exhaustMap,
  filter,
  finalize,
  interval,
  map,
  merge,
  pairwise,
  switchMap,
  tap,
} from 'rxjs';
import { RUNTIME_CONFIG } from '../config/runtime-config';
import { type ApiError, toApiError } from '../api/api-error';
import { LiveService } from './live.service';

export type QueryStatus = 'loading' | 'updating' | 'refreshing' | 'idle' | 'error';
export type FetchKind = 'initial' | 'params' | 'poll' | 'manual';

export interface LiveQuery<R> {
  /** Último resultado aplicado (mantido durante novas buscas). */
  data: Signal<R | undefined>;
  status: Signal<QueryStatus>;
  error: Signal<ApiError | null>;
  /** Resultado de polling retido por `accept` (ex.: "3 novos registros"). */
  pending: Signal<R | undefined>;
  refresh(): void;
  /** Aplica o resultado retido. */
  applyPending(): void;
  /** Substitui o dado localmente (atualização otimista). */
  set(value: R): void;
}

export interface LiveQueryOptions<P, R> {
  /** Parâmetros reativos; null = não buscar. */
  params: () => P | null;
  fetch: (params: P) => Observable<R>;
  /** Polling ligado? (padrão: sim, no intervalo do config). */
  live?: boolean;
  intervalMs?: number;
  debounceMs?: number;
  /** Decide se um resultado de polling é aplicado ou retido em `pending`. */
  accept?: (next: R, prev: R | undefined, kind: FetchKind) => boolean;
  /** Chamado a cada resultado aplicado. */
  onData?: (next: R, prev: R | undefined, kind: FetchKind) => void;
}

/**
 * Consulta com tempo real (porta do tick do records-table.tsx):
 * mudança de parâmetro → debounce 300 ms → busca; depois, polling a cada 8 s
 * só com a aba visível e sem pausa. `exhaustMap` ignora ticks enquanto uma
 * busca está em andamento (evita empilhar requisições — incidente de pool de
 * conexões de 22/09). Voltar para a aba dispara uma busca imediata.
 */
export function liveQuery<P, R>(opts: LiveQueryOptions<P, R>): LiveQuery<R> {
  const live = inject(LiveService);
  const cfg = inject(RUNTIME_CONFIG);
  const destroyRef = inject(DestroyRef);

  const data = signal<R | undefined>(undefined);
  const pending = signal<R | undefined>(undefined);
  const status = signal<QueryStatus>('loading');
  const error = signal<ApiError | null>(null);
  const manual$ = new Subject<void>();
  const pollMs = opts.intervalMs ?? cfg.realtimeMs;

  const params = computed(opts.params);
  const regained$ = toObservable(live.active).pipe(
    pairwise(),
    filter(([was, is]) => !was && is),
    map(() => undefined),
  );

  let first = true;
  toObservable(params)
    .pipe(
      debounceTime(opts.debounceMs ?? 300),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      switchMap((p) => {
        if (p == null) {
          status.set('idle');
          return EMPTY;
        }
        pending.set(undefined);
        const run = (kind: FetchKind) =>
          defer(() => {
            status.set(data() === undefined ? 'loading' : kind === 'poll' ? 'refreshing' : 'updating');
            live.inflight.update((n) => n + 1);
            return opts.fetch(p).pipe(
              tap((next) => {
                const prev = data();
                error.set(null);
                live.markUpdated();
                if (kind === 'poll' && opts.accept && !opts.accept(next, prev, kind)) {
                  pending.set(next);
                } else {
                  pending.set(undefined);
                  data.set(next);
                  opts.onData?.(next, prev, kind);
                }
                status.set('idle');
              }),
              catchError((err) => {
                error.set(toApiError(err));
                live.hasError.set(true);
                status.set('error');
                return EMPTY;
              }),
              finalize(() => live.inflight.update((n) => Math.max(0, n - 1))),
            );
          });
        const kind: FetchKind = first ? 'initial' : 'params';
        first = false;
        const ticks$ = merge(
          opts.live === false ? EMPTY : interval(pollMs).pipe(filter(() => live.active()), map(() => 'poll' as const)),
          opts.live === false ? EMPTY : regained$.pipe(map(() => 'poll' as const)),
          manual$.pipe(map(() => 'manual' as const)),
        );
        return concat(run(kind), ticks$.pipe(exhaustMap((k) => run(k))));
      }),
      takeUntilDestroyed(destroyRef),
    )
    .subscribe();

  return {
    data,
    status,
    error,
    pending,
    refresh: () => manual$.next(),
    applyPending: () => {
      const next = pending();
      if (next !== undefined) {
        const prev = data();
        data.set(next);
        pending.set(undefined);
        opts.onData?.(next, prev, 'manual');
      }
    },
    set: (value: R) => data.set(value),
  };
}
