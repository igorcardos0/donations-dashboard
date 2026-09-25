import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type {
  AppRedirectRecord,
  CreateManualFieldPayload,
  ManualField,
  ManualRecord,
  UpdateManualFieldPayload,
} from '@core/models';
import { ApiClient } from '../api/api-client';

/** Módulos por projeto: registros manuais e atribuição do app. */
@Service()
export class ModulesApi {
  private readonly api = inject(ApiClient);

  manual(slug: string): Observable<{ fields: ManualField[]; records: ManualRecord[] }> {
    return this.api.get(`/funnels/${slug}/manual-records`);
  }

  createManual(slug: string, values: Record<string, unknown>): Observable<ManualRecord> {
    return this.api.post<{ record: ManualRecord }>(`/funnels/${slug}/manual-records`, { values }).pipe(map((r) => r.record));
  }

  deleteManual(slug: string, ids: number[]): Observable<number> {
    return this.api.post<{ deleted: number }>(`/funnels/${slug}/manual-records/delete`, { ids }).pipe(map((r) => r.deleted));
  }

  createField(slug: string, payload: CreateManualFieldPayload): Observable<ManualField> {
    return this.api.post<{ field: ManualField }>(`/funnels/${slug}/manual-records/fields`, payload).pipe(map((r) => r.field));
  }

  updateField(slug: string, id: number, payload: UpdateManualFieldPayload): Observable<ManualField> {
    return this.api
      .patch<{ field: ManualField }>(`/funnels/${slug}/manual-records/fields/${id}`, payload)
      .pipe(map((r) => r.field));
  }

  deleteField(slug: string, id: number): Observable<number> {
    return this.api.delete<{ id: number }>(`/funnels/${slug}/manual-records/fields/${id}`).pipe(map((r) => r.id));
  }

  appRedirects(slug: string): Observable<{ total: number; records: AppRedirectRecord[] }> {
    return this.api.get(`/funnels/${slug}/app-redirects`);
  }

  deleteAppRedirects(slug: string, cids: string[]): Observable<number> {
    return this.api.post<{ deleted: number }>(`/funnels/${slug}/app-redirects/delete`, { cids }).pipe(map((r) => r.deleted));
  }
}
