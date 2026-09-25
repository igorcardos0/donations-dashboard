import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type {
  CreateFunnelPayload,
  DomainConfig,
  Funnel,
  MetricsFunnel,
  SlugConfig,
  UpdateFunnelPayload,
} from '@core/models';
import { ApiClient } from '../api/api-client';

/** /funnels e configurações de envio por domínio/página. */
@Service()
export class FunnelsApi {
  private readonly api = inject(ApiClient);

  list(): Observable<Funnel[]> {
    return this.api.get<{ funnels: Funnel[] }>('/funnels').pipe(map((r) => r.funnels));
  }

  /** Lista mínima para quem só tem `metricas.view`. */
  listForMetrics(): Observable<MetricsFunnel[]> {
    return this.api.get<{ funnels: MetricsFunnel[] }>('/metrics/funnels').pipe(map((r) => r.funnels));
  }

  get(slug: string): Observable<Funnel> {
    return this.api.get<{ funnel: Funnel }>(`/funnels/${encodeURIComponent(slug)}`).pipe(map((r) => r.funnel));
  }

  secret(id: number): Observable<string | null> {
    return this.api.get<{ webhookSecret: string | null }>(`/funnels/${id}/secret`).pipe(map((r) => r.webhookSecret));
  }

  create(payload: CreateFunnelPayload): Observable<Funnel> {
    return this.api.post<{ funnel: Funnel }>('/funnels', payload).pipe(map((r) => r.funnel));
  }

  update(id: number, payload: UpdateFunnelPayload): Observable<Funnel> {
    return this.api.patch<{ funnel: Funnel }>(`/funnels/${id}`, payload).pipe(map((r) => r.funnel));
  }

  remove(id: number): Observable<{ id: number; slug: string; deletedTable: string }> {
    return this.api
      .delete<{ result: { id: number; slug: string; deletedTable: string } }>(`/funnels/${id}`)
      .pipe(map((r) => r.result));
  }

  campaignDomains(slug: string): Observable<string[]> {
    return this.api.get<{ domains: string[] }>(`/funnels/${slug}/campaign-domains`).pipe(map((r) => r.domains));
  }

  domainConfigs(slug: string): Observable<DomainConfig[]> {
    return this.api.get<{ configs: DomainConfig[] }>(`/funnels/${slug}/domain-configs`).pipe(map((r) => r.configs));
  }

  saveDomainConfigs(slug: string, configs: DomainConfig[]): Observable<DomainConfig[]> {
    return this.api.put<{ configs: DomainConfig[] }>(`/funnels/${slug}/domain-configs`, { configs }).pipe(map((r) => r.configs));
  }

  pageDomains(slug: string): Observable<{ domains: string[]; hasNull: boolean }> {
    return this.api.get<{ domains: string[]; hasNull: boolean }>(`/funnels/${slug}/page-domains`);
  }

  pageSlugs(slug: string, domain?: string): Observable<{ slugs: string[]; hasNull: boolean }> {
    return this.api.get<{ slugs: string[]; hasNull: boolean }>(`/funnels/${slug}/page-slugs`, { domain });
  }

  slugConfigs(slug: string, domain?: string): Observable<SlugConfig[]> {
    return this.api.get<{ configs: SlugConfig[] }>(`/funnels/${slug}/slug-configs`, { domain }).pipe(map((r) => r.configs));
  }

  saveSlugConfigs(slug: string, domain: string, configs: SlugConfig[]): Observable<SlugConfig[]> {
    return this.api
      .put<{ configs: SlugConfig[] }>(`/funnels/${slug}/slug-configs`, { domain, configs })
      .pipe(map((r) => r.configs));
  }
}
