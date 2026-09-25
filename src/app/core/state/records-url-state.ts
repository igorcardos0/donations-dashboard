import { computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  type RecordsFilters,
  filtersFromParams,
  filtersToParams,
  patchFilters,
} from '@domain/records-filters';

/**
 * Filtros de Doações/Visão geral lidos e gravados na URL (compartilháveis,
 * voltar/avançar funcionam). Valores padrão não aparecem na URL.
 */
export function injectRecordsUrlState() {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const params = toSignal(route.queryParamMap, { initialValue: route.snapshot.queryParamMap });
  const filters = computed(() => filtersFromParams(params()));

  function write(next: RecordsFilters, extra: Record<string, string | null> = {}): void {
    void router.navigate([], {
      relativeTo: route,
      queryParams: { ...filtersToParams(next), ...extra },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  return {
    filters,
    params,
    /** Aplica e volta à página 1 (exceto quando o patch é de página). */
    update: (patch: Partial<RecordsFilters>, extra?: Record<string, string | null>) => write(patchFilters(filters(), patch), extra),
    replace: (next: RecordsFilters) => write(next),
    /** Parâmetros extras da URL (ex.: `lead` da gaveta). */
    setParam: (key: string, value: string | null, replaceUrl = false) =>
      void router.navigate([], { relativeTo: route, queryParams: { [key]: value }, queryParamsHandling: 'merge', replaceUrl }),
  };
}
