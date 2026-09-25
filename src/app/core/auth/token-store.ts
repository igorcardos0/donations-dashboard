import { Service, signal } from '@angular/core';
import type { SessionPayload } from '@core/models';

const KEY = 'sos.session';

export interface StoredSession {
  token: string;
  /** ms */
  expiresAt: number;
}

/**
 * Onde o token fica: localStorage com "Permanecer conectado" (30 dias) e
 * sessionStorage sem (12 h, some ao fechar o navegador). Sincroniza entre abas
 * pelo evento `storage`.
 */
@Service()
export class TokenStore {
  /** Incrementa quando outra aba muda a sessão. */
  readonly externalChange = signal(0);

  constructor() {
    try {
      window.addEventListener('storage', (e) => {
        if (e.key === KEY) this.externalChange.update((n) => n + 1);
      });
    } catch {
      /* SSR/testes */
    }
  }

  read(): StoredSession | null {
    for (const store of [localStorage, sessionStorage]) {
      try {
        const raw = store.getItem(KEY);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as StoredSession;
        if (parsed?.token && parsed.expiresAt > Date.now()) return parsed;
        store.removeItem(KEY);
      } catch {
        /* ignore */
      }
    }
    return null;
  }

  write(token: string, expiresAt: number, remember: boolean): void {
    this.clear();
    const value = JSON.stringify({ token, expiresAt } satisfies StoredSession);
    try {
      (remember ? localStorage : sessionStorage).setItem(KEY, value);
    } catch {
      /* ignore */
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }

  token(): string | null {
    return this.read()?.token ?? null;
  }
}

/** Lê o payload (sem validar a assinatura — isso é do backend). */
export function decodeToken(token: string): SessionPayload | null {
  try {
    const [payload] = token.split('.');
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json) as SessionPayload;
  } catch {
    return null;
  }
}
