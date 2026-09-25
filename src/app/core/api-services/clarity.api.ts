import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type { ClarityConfig, ClarityConfigPayload, ClarityPageSort, ClarityPages, ClaritySummary, ClaritySyncResult } from '@core/models';
import { ApiClient } from '../api/api-client';

/** /clarity/:slug/* — comportamento na página (Microsoft Clarity). */
@Service()
export class ClarityApi {
  private readonly api = inject(ApiClient);

  /** Projetos com Clarity ativo no escopo do usuário (para quem só tem clarity.view). */
  projects(): Observable<{ slug: string; name: string }[]> {
    return this.api.get<{ projects: { slug: string; name: string }[] }>('/clarity/projects').pipe(map((r) => r.projects));
  }

  config(slug: string): Observable<ClarityConfig> {
    return this.api.get<{ config: ClarityConfig }>(`/clarity/${encodeURIComponent(slug)}/config`).pipe(map((r) => r.config));
  }

  /** `date` = dia da coleta (YYYY-MM-DD); ausente = a mais recente. */
  summary(slug: string, date?: string | null): Observable<ClaritySummary> {
    return this.api.get<ClaritySummary>(`/clarity/${encodeURIComponent(slug)}/summary`, { days: 1, date: date ?? undefined });
  }

  pages(slug: string, q: { date?: string | null; sort: ClarityPageSort; minSessions: number; limit?: number }): Observable<ClarityPages> {
    return this.api.get<ClarityPages>(`/clarity/${encodeURIComponent(slug)}/pages`, {
      days: 1,
      date: q.date ?? undefined,
      sort: q.sort,
      minSessions: q.minSessions,
      limit: q.limit ?? 50,
    });
  }

  /** clarity.edit. O token vai cifrado para o banco e nunca volta. */
  saveConfig(slug: string, payload: ClarityConfigPayload): Observable<ClarityConfig> {
    return this.api.put<{ config: ClarityConfig }>(`/clarity/${encodeURIComponent(slug)}/config`, payload).pipe(map((r) => r.config));
  }

  /** clarity.sync — GASTA COTA da API do Clarity (3 das 10 chamadas diárias). Timeout de 120 s no interceptor. */
  sync(slug: string): Observable<ClaritySyncResult> {
    return this.api.post<{ result: ClaritySyncResult }>(`/clarity/${encodeURIComponent(slug)}/sync`, { days: 1 }).pipe(map((r) => r.result));
  }
}
