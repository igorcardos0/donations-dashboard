import { HttpErrorResponse } from '@angular/common/http';

export type ApiErrorCode =
  | 'network'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'server'
  | 'timeout'
  | 'unknown';

/** Erro normalizado da API — a UI só lida com isto. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly path: string | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function codeFor(status: number): ApiErrorCode {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 400 || status === 422) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
}

const DEFAULT_MESSAGES: Record<ApiErrorCode, string> = {
  network: 'Não foi possível conectar ao servidor. Verifique sua conexão.',
  unauthorized: 'Sua sessão expirou. Entre novamente.',
  forbidden: 'Você não tem permissão para isso.',
  not_found: 'Não encontrado.',
  conflict: 'Conflito com o estado atual.',
  validation: 'Dados inválidos.',
  server: 'O servidor encontrou um erro. Tente novamente.',
  timeout: 'O servidor demorou para responder. Tente novamente.',
  unknown: 'Algo deu errado.',
};

/**
 * Mensagem do corpo de erro. O backend manda três formatos:
 * `{ok:false, error, message}` (exceções próprias), `{message: string[]}`
 * (ValidationPipe do Nest) e `{ok:false, error:'VALIDATION', issues:[{message, path}]}`
 * (zod, sem `message`).
 */
export function bodyMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { message?: unknown; issues?: unknown };
  if (Array.isArray(b.message)) return b.message.map(String).join('; ') || null;
  if (typeof b.message === 'string' && b.message.trim()) return b.message;
  if (Array.isArray(b.issues) && b.issues.length) {
    const first = b.issues[0] as { message?: unknown };
    if (typeof first?.message === 'string' && first.message.trim()) return first.message;
  }
  return null;
}

export function toApiError(err: unknown, path: string | null = null): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof HttpErrorResponse) {
    const code = codeFor(err.status);
    return new ApiError(err.status, code, bodyMessage(err.error) ?? DEFAULT_MESSAGES[code], path ?? err.url);
  }
  if (err && typeof err === 'object' && (err as { name?: string }).name === 'TimeoutError') {
    return new ApiError(0, 'timeout', DEFAULT_MESSAGES.timeout, path);
  }
  return new ApiError(0, 'unknown', err instanceof Error ? err.message : DEFAULT_MESSAGES.unknown, path);
}

/** Resposta 2xx com {ok:false} também é erro. */
export function envelopeError(body: unknown, path: string): ApiError {
  return new ApiError(200, 'unknown', bodyMessage(body) ?? DEFAULT_MESSAGES.unknown, path);
}
