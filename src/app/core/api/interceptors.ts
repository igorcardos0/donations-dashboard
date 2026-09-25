import { type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError, timeout } from 'rxjs';
import { RUNTIME_CONFIG } from '../config/runtime-config';
import { TokenStore } from '../auth/token-store';
import { SessionService } from '../auth/session.service';
import { toApiError } from './api-error';

const isApiPath = (url: string) => url.startsWith('/') && !url.startsWith('//');

/** Prefixa a base da API nos paths relativos ('/funnels' → '/api/funnels'). */
export const baseUrlInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiPath(req.url)) return next(req);
  const base = inject(RUNTIME_CONFIG).apiBaseUrl.replace(/\/$/, '');
  return next(req.clone({ url: `${base}${req.url}`, setHeaders: { Accept: 'application/json' } }));
};

/** Bearer (padrão) ou cookie httpOnly (withCredentials), conforme `authMode`. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const cfg = inject(RUNTIME_CONFIG);
  if (cfg.authMode === 'cookie') return next(req.clone({ withCredentials: true }));
  const token = inject(TokenStore).token();
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};

export const timeoutInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(timeout(req.url.includes('/metrics') || isClaritySync(req.url) ? 120_000 : 30_000));

/** A coleta do Clarity faz 3 chamadas seguidas ao Clarity (até 30 s cada) e gasta cota: não pode desistir antes do servidor. */
function isClaritySync(url: string): boolean {
  return /\/clarity\/[^/]+\/sync$/.test(url.split('?')[0]);
}

/** Normaliza erros e trata 401 (fora do login) expirando a sessão. */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionService);
  return next(req).pipe(
    catchError((err: unknown) => {
      const apiError = toApiError(err, req.url);
      if (apiError.code === 'unauthorized' && !req.url.includes('/auth/') && session.status() === 'authenticated') {
        session.expire();
      }
      return throwError(() => apiError);
    }),
  );
};
