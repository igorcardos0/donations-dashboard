import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import { envelopeError } from './api-error';

type Query = Record<string, string | number | boolean | null | undefined>;

/**
 * Cliente da API do backend. Os paths são relativos à base (ex.: '/funnels');
 * o interceptor de base prefixa `apiBaseUrl`. Toda resposta vem no envelope
 * {ok:true, ...}; {ok:false} vira erro mesmo com status 200.
 */
@Service()
export class ApiClient {
  private readonly http = inject(HttpClient);

  get<T>(path: string, query?: Query): Observable<T> {
    return this.http.get<T>(path, { params: toParams(query) }).pipe(map((r) => unwrap(r, path)));
  }

  post<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http.post<T>(path, body).pipe(map((r) => unwrap(r, path)));
  }

  put<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http.put<T>(path, body).pipe(map((r) => unwrap(r, path)));
  }

  patch<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http.patch<T>(path, body).pipe(map((r) => unwrap(r, path)));
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(path).pipe(map((r) => unwrap(r, path)));
  }
}

function unwrap<T>(res: T, path: string): T {
  if (res && typeof res === 'object' && (res as { ok?: unknown }).ok === false) throw envelopeError(res, path);
  return res;
}

function toParams(query?: Query): HttpParams | undefined {
  if (!query) return undefined;
  let params = new HttpParams();
  for (const [k, v] of Object.entries(query)) if (v != null) params = params.set(k, String(v));
  return params;
}
