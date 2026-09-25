import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type { UaMetrics, UaMetricsParams } from '@core/models';
import { ApiClient } from '../api/api-client';

/** Análise de conversão por navegador/dispositivo (metricas.view). Timeout de 120 s no interceptor. */
@Service()
export class MetricsApi {
  private readonly api = inject(ApiClient);

  userAgent(slug: string, params: UaMetricsParams): Observable<UaMetrics> {
    return this.api
      .post<{ metrics: UaMetrics }>(`/funnels/${encodeURIComponent(slug)}/metrics/user-agent`, params)
      .pipe(map((r) => r.metrics));
  }
}
