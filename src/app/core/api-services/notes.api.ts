import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type { PanelNote } from '@core/models';
import { ApiClient } from '../api/api-client';

/** /panel-notes — Notas da equipe (antes "Lembretes"). Permissões notas.view/notas.edit (doc backend 05). */
@Service()
export class NotesApi {
  private readonly api = inject(ApiClient);

  list(): Observable<PanelNote[]> {
    return this.api.get<{ notes: PanelNote[] }>('/panel-notes').pipe(map((r) => r.notes));
  }

  create(title: string, content: string): Observable<PanelNote> {
    return this.api.post<{ note: PanelNote }>('/panel-notes', { title, content }).pipe(map((r) => r.note));
  }

  update(key: string, patch: { title?: string; content?: string }): Observable<PanelNote> {
    return this.api.patch<{ note: PanelNote }>(`/panel-notes/${encodeURIComponent(key)}`, patch).pipe(map((r) => r.note));
  }

  remove(key: string): Observable<string> {
    return this.api.delete<{ key: string }>(`/panel-notes/${encodeURIComponent(key)}`).pipe(map((r) => r.key));
  }
}
