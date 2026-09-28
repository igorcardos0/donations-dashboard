import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type {
  SentinelAlert,
  SentinelGlobalPatch,
  SentinelLaunch,
  SentinelLaunchDetail,
  SentinelProjectPatch,
  SentinelSettingsResponse,
  SentinelStatus,
} from '@core/models';
import { ApiClient } from '../api/api-client';

/** /sentinel/* — vigia de pagamentos e modo lançamento (alertas.view / alertas.edit). */
@Service()
export class SentinelApi {
  private readonly api = inject(ApiClient);

  status(): Observable<SentinelStatus> {
    return this.api.get<SentinelStatus>('/sentinel/status');
  }

  /** Interruptor (chave mestra + projetos com escolha gravada) e o "O que vigiar" de cada projeto. */
  settings(): Observable<SentinelSettingsResponse> {
    return this.api.get<SentinelSettingsResponse>('/sentinel/settings');
  }

  /** Muda o que se vigia num projeto: só os campos enviados. */
  updateProject(slug: string, patch: SentinelProjectPatch): Observable<SentinelSettingsResponse> {
    return this.api.put<SentinelSettingsResponse>(`/sentinel/settings/${encodeURIComponent(slug)}`, patch);
  }

  /** Chave mestra, horário silencioso e canal dos erros da API (só admin). */
  updateGlobal(patch: SentinelGlobalPatch): Observable<SentinelSettingsResponse> {
    return this.api.put<SentinelSettingsResponse>('/sentinel/settings/*', patch);
  }

  alerts(q: { slug?: string; status?: 'open' | 'resolved' | 'all'; launchId?: number; limit?: number }): Observable<SentinelAlert[]> {
    return this.api.get<{ alerts: SentinelAlert[] }>('/sentinel/alerts', q).pipe(map((r) => r.alerts));
  }

  ack(id: number): Observable<SentinelAlert> {
    return this.api.post<{ alert: SentinelAlert }>(`/sentinel/alerts/${id}/ack`).pipe(map((r) => r.alert));
  }

  silence(id: number, hours: 1 | 6 | 24): Observable<SentinelAlert> {
    return this.api.post<{ alert: SentinelAlert }>(`/sentinel/alerts/${id}/silence`, { hours }).pipe(map((r) => r.alert));
  }

  launches(q: { slug?: string; status?: 'watching' | 'done' | 'all'; limit?: number }): Observable<SentinelLaunch[]> {
    return this.api.get<{ launches: SentinelLaunch[] }>('/sentinel/launches', q).pipe(map((r) => r.launches));
  }

  launch(id: number): Observable<SentinelLaunchDetail> {
    return this.api.get<SentinelLaunchDetail>(`/sentinel/launches/${id}`);
  }

  /** "Monitorar lançamento": 24 h de observação da página. */
  startLaunch(slug: string, url: string): Observable<SentinelLaunch> {
    return this.api.post<{ launch: SentinelLaunch }>('/sentinel/launches', { slug, url }).pipe(map((r) => r.launch));
  }

  closeLaunch(id: number): Observable<SentinelLaunch> {
    return this.api.post<{ launch: SentinelLaunch }>(`/sentinel/launches/${id}/close`).pipe(map((r) => r.launch));
  }
}
