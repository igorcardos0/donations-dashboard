import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toast } from '@spartan-ng/brain/sonner';
import type { CurrentUser, LoginResponse } from '@core/models';
import { ApiClient } from '../api/api-client';
import { toApiError } from '../api/api-error';
import { TokenStore } from './token-store';

export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous';

/**
 * Sessão do usuário. O token é emitido pelo backend (POST /auth/login) e enviado
 * como Bearer; `me` vem de GET /users/me no boot.
 */
@Service()
export class SessionService {
  private readonly api = inject(ApiClient);
  private readonly tokens = inject(TokenStore);
  private readonly router = inject(Router);

  readonly user = signal<CurrentUser | null>(null);
  readonly status = signal<SessionStatus>('unknown');
  readonly expiresAt = signal<number | null>(null);
  readonly isAdmin = computed(() => this.user()?.isAdmin ?? false);

  private expiryTimer: ReturnType<typeof setTimeout> | null = null;
  private expiring = false;

  constructor() {
    // Outra aba entrou/saiu: acompanha.
    effect(() => {
      if (this.tokens.externalChange() === 0) return;
      untracked(() => {
        const stored = this.tokens.read();
        if (!stored && this.status() === 'authenticated') this.expire('Você saiu em outra aba.');
        else if (stored && this.status() !== 'authenticated') void this.init().then(() => this.router.navigateByUrl('/'));
      });
    });
  }

  /** Chamado no boot (provideAppInitializer). Nunca rejeita. */
  async init(): Promise<void> {
    const stored = this.tokens.read();
    if (!stored) {
      this.status.set('anonymous');
      return;
    }
    // Falha passageira (500/rede) no boot não pode deslogar: tenta de novo algumas vezes.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await firstValueFrom(this.api.get<{ user: CurrentUser }>('/users/me'));
        this.setAuthenticated(res.user, stored.expiresAt);
        return;
      } catch (err) {
        const e = toApiError(err);
        if (e.code === 'unauthorized' || e.code === 'forbidden') {
          this.tokens.clear();
          break;
        }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
    // Sem backend: segue como anônimo (o token fica guardado para a próxima tentativa).
    this.status.set('anonymous');
  }

  async login(email: string, password: string, remember: boolean): Promise<void> {
    const res = await firstValueFrom(this.api.post<LoginResponse>('/auth/login', { email, password, remember }));
    const expiresAt = Date.parse(res.expiresAt);
    this.tokens.write(res.token, expiresAt, remember);
    this.expiring = false;
    // Revalida com /users/me (fonte da verdade das permissões).
    try {
      const me = await firstValueFrom(this.api.get<{ user: CurrentUser }>('/users/me'));
      this.setAuthenticated(me.user, expiresAt);
    } catch {
      this.setAuthenticated(res.user, expiresAt);
    }
  }

  logout(): void {
    this.api.post('/auth/logout').subscribe({ error: () => undefined });
    this.clear();
    void this.router.navigateByUrl('/entrar');
  }

  /** Sessão inválida (401) ou expirada: volta ao login preservando o destino. */
  expire(message = 'Sua sessão expirou. Entre novamente.'): void {
    if (this.expiring) return;
    this.expiring = true;
    const redirect = this.router.url.startsWith('/entrar') ? null : this.router.url;
    this.clear();
    toast.warning(message);
    void this.router.navigate(['/entrar'], { queryParams: redirect ? { redirect } : {} });
  }

  can(key: string): boolean {
    const u = this.user();
    return !!u && (u.isAdmin || u.permissions.includes(key));
  }

  canAny(keys: readonly string[]): boolean {
    const u = this.user();
    return !!u && (u.isAdmin || keys.some((k) => u.permissions.includes(k)));
  }

  private setAuthenticated(user: CurrentUser, expiresAt: number): void {
    this.user.set(user);
    this.expiresAt.set(expiresAt);
    this.status.set('authenticated');
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    const ms = expiresAt - Date.now();
    if (ms > 0 && ms < 2 ** 31 - 1) this.expiryTimer = setTimeout(() => this.expire(), ms);
  }

  private clear(): void {
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    this.tokens.clear();
    this.user.set(null);
    this.expiresAt.set(null);
    this.status.set('anonymous');
  }
}
