import { Service, inject } from '@angular/core';
import { type Observable, map } from 'rxjs';
import type {
  CreatePixelRoutesBatchPayload,
  CreateUtmifyTokenPayload,
  PixelRoute,
  TokenUsage,
  UpdatePixelRoutePayload,
  UpdateUtmifyTokenPayload,
  UtmifyToken,
} from '@core/models';
import { ApiClient } from '../api/api-client';

/** Tokens Utmify (/utmify-tokens) e rotas de pixels Meta (/fb-pixel-routes). */
@Service()
export class IntegrationsApi {
  private readonly api = inject(ApiClient);

  // ----- Tokens Utmify -----

  utmifyTokens(): Observable<UtmifyToken[]> {
    return this.api.get<{ tokens: UtmifyToken[] }>('/utmify-tokens').pipe(map((r) => r.tokens));
  }

  createToken(payload: CreateUtmifyTokenPayload): Observable<UtmifyToken> {
    return this.api.post<{ token: UtmifyToken }>('/utmify-tokens', payload).pipe(map((r) => r.token));
  }

  /** Sem `token` no payload, o valor atual é mantido. */
  updateToken(id: number, payload: UpdateUtmifyTokenPayload): Observable<UtmifyToken> {
    return this.api.patch<{ token: UtmifyToken }>(`/utmify-tokens/${id}`, payload).pipe(map((r) => r.token));
  }

  /** Onde o token está vinculado (features.tokenUsage), no escopo do usuário. */
  tokenUsage(id: number): Observable<TokenUsage[]> {
    return this.api.get<{ usage: TokenUsage[] }>(`/utmify-tokens/${id}/usage`).pipe(map((r) => r.usage));
  }

  removeToken(id: number): Observable<number> {
    return this.api.delete<{ id: number }>(`/utmify-tokens/${id}`).pipe(map((r) => r.id));
  }

  // ----- Pixels Meta -----

  pixelRoutes(): Observable<PixelRoute[]> {
    return this.api.get<{ routes: PixelRoute[] }>('/fb-pixel-routes').pipe(map((r) => r.routes));
  }

  /** Access token completo de uma rota (pixels.edit). */
  pixelToken(id: number): Observable<string | null> {
    return this.api.get<{ token: string | null }>(`/fb-pixel-routes/${id}/token`).pipe(map((r) => r.token));
  }

  createPixels(payload: CreatePixelRoutesBatchPayload): Observable<PixelRoute[]> {
    return this.api.post<{ routes: PixelRoute[] }>('/fb-pixel-routes/batch', payload).pipe(map((r) => r.routes));
  }

  /** Novas condições copiando pixel, token e status da rota de origem. Devolve só as criadas. */
  addConditions(sourceId: number, matchValues: string[]): Observable<PixelRoute[]> {
    return this.api.post<{ routes: PixelRoute[] }>(`/fb-pixel-routes/${sourceId}/conditions`, { matchValues }).pipe(map((r) => r.routes));
  }

  /**
   * ATENÇÃO: o backend atual zera a palavra-chave quando `matchValue` não vem
   * no PATCH (docs/backend/07-integracoes.md). Mande sempre o valor atual.
   */
  updatePixel(id: number, payload: UpdatePixelRoutePayload & { matchValue: string | null }): Observable<PixelRoute> {
    return this.api.patch<{ route: PixelRoute }>(`/fb-pixel-routes/${id}`, payload).pipe(map((r) => r.route));
  }

  removePixel(id: number): Observable<number> {
    return this.api.delete<{ id: number }>(`/fb-pixel-routes/${id}`).pipe(map((r) => r.id));
  }
}
