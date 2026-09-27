import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import {
  EMPTY_PAID_BREAKDOWN,
  type DispatchResult,
  type FunnelSummary,
  type IshLunaRecord,
  type RecordFacets,
  type RecordsQueryParams,
  type RecordsQueryResult,
  type RecordsStats,
  type RecordsStatsParams,
  type CheckoutInsights,
} from '@core/models';
import { ApiClient } from '../api/api-client';

/** POST /funnels/:slug/records/* */
@Service()
export class RecordsApi {
  private readonly api = inject(ApiClient);

  query(slug: string, params: RecordsQueryParams): Observable<RecordsQueryResult> {
    return this.api
      .post<RecordsQueryResult>(`/funnels/${slug}/records/query`, params)
      .pipe(map((r) => ({ ...r, paidBreakdown: r.paidBreakdown ?? EMPTY_PAID_BREAKDOWN })));
  }

  facets(slug: string, params: RecordsQueryParams): Observable<RecordFacets> {
    return this.api.post<RecordFacets>(`/funnels/${slug}/records/facets`, params);
  }

  /** [novo] Série temporal + grupos. Ver docs/backend/04-endpoint-stats.md. */
  stats(slug: string, params: RecordsStatsParams): Observable<RecordsStats> {
    return this.api.post<RecordsStats>(`/funnels/${slug}/records/stats`, params);
  }

  /** "Checkouts que mais convertem" (features.checkoutInsights): período, histórico da página e comparação com a região. */
  checkouts(slug: string, params: { dataFrom: string | null; dataTo: string | null }): Observable<CheckoutInsights> {
    return this.api.post<CheckoutInsights>(`/funnels/${slug}/records/checkouts`, params);
  }

  all(slug: string, limit = 5000): Observable<{ funnel: FunnelSummary; total: number; records: IshLunaRecord[] }> {
    return this.api.get(`/funnels/${slug}/records`, { limit });
  }

  /** Um registro pelo lead_id (features.recordById). */
  get(slug: string, leadId: string): Observable<IshLunaRecord> {
    return this.api
      .get<{ record: IshLunaRecord }>(`/funnels/${encodeURIComponent(slug)}/records/${encodeURIComponent(leadId)}`)
      .pipe(map((r) => r.record));
  }

  markPayment(slug: string, leadId: string, amount: number, phone: string | null): Observable<IshLunaRecord> {
    return this.api
      .post<{ record: IshLunaRecord }>(`/funnels/${slug}/records/mark-payment`, { leadId, amount, phone })
      .pipe(map((r) => r.record));
  }

  updateFields(slug: string, leadId: string, fields: { amount?: number; phone?: string | null }): Observable<IshLunaRecord> {
    return this.api
      .post<{ record: IshLunaRecord }>(`/funnels/${slug}/records/update-fields`, { leadId, ...fields })
      .pipe(map((r) => r.record));
  }

  dispatch(slug: string, leadId: string): Observable<DispatchResult> {
    return this.api
      .post<DispatchResult>(`/funnels/${slug}/records/dispatch`, { leadId })
      .pipe(map((r) => ({ domain: r.domain, utmify: r.utmify, capi: r.capi })));
  }

  remove(slug: string, leadIds: string[]): Observable<number> {
    return this.api.post<{ deleted: number }>(`/funnels/${slug}/records/delete`, { leadIds }).pipe(map((r) => r.deleted ?? 0));
  }
}
