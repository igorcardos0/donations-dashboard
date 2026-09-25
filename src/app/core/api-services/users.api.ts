import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type { CreateUserPayload, PanelUser, PermissionGroup, UpdateUserPayload } from '@core/models';
import { ApiClient } from '../api/api-client';

/** /users — equipe, permissões, acesso por projeto e senha. */
@Service()
export class UsersApi {
  private readonly api = inject(ApiClient);

  list(): Observable<PanelUser[]> {
    return this.api.get<{ users: PanelUser[] }>('/users').pipe(map((r) => r.users));
  }

  /** Só administradores. */
  permissionsCatalog(): Observable<PermissionGroup[]> {
    return this.api.get<{ groups: PermissionGroup[] }>('/users/permissions-catalog').pipe(map((r) => r.groups));
  }

  create(payload: CreateUserPayload): Observable<PanelUser> {
    return this.api.post<{ user: PanelUser }>('/users', payload).pipe(map((r) => r.user));
  }

  update(id: number, payload: UpdateUserPayload): Observable<PanelUser> {
    return this.api.patch<{ user: PanelUser }>(`/users/${id}`, payload).pipe(map((r) => r.user));
  }

  remove(id: number): Observable<number> {
    return this.api.delete<{ id: number }>(`/users/${id}`).pipe(map((r) => r.id));
  }

  /** A própria senha, ou a de outro usuário com `usuarios.password`. */
  setPassword(id: number, password: string): Observable<number> {
    return this.api.patch<{ id: number }>(`/users/${id}/password`, { password }).pipe(map((r) => r.id));
  }

  setPermissions(id: number, permissions: string[]): Observable<PanelUser> {
    return this.api.put<{ user: PanelUser }>(`/users/${id}/permissions`, { permissions }).pipe(map((r) => r.user));
  }

  setFunnels(id: number, funnelIds: number[]): Observable<PanelUser> {
    return this.api.put<{ user: PanelUser }>(`/users/${id}/funnels`, { funnelIds }).pipe(map((r) => r.user));
  }
}
