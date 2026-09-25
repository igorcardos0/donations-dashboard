import { NgOptimizedImage } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEye, lucideEyeOff, lucideLoaderCircle, lucideLock, lucideMail } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { safeRedirectPath } from '@core/auth/safe-redirect';
import { MOCK_MODE } from '@core/config/runtime-config';

const DEMO_USERS = [
  { email: 'admin@demo.local', role: 'Administrador — vê tudo' },
  { email: 'operador@demo.local', role: 'Operador — 2 projetos, manuais e app' },
  { email: 'analista@demo.local', role: 'Analista — só Análise, 1 projeto' },
  { email: 'notas@demo.local', role: 'Só notas' },
];

@Component({
  selector: 'app-login-page',
  imports: [HlmButton, HlmCheckbox, HlmInput, HlmLabel, NgIcon, NgOptimizedImage],
  providers: [provideIcons({ lucideMail, lucideLock, lucideEye, lucideEyeOff, lucideLoaderCircle })],
  host: { class: 'bg-muted/40 flex min-h-svh items-center justify-center p-4' },
  template: `
    <div class="w-full max-w-sm">
      <div class="mb-6 flex flex-col items-center gap-3 text-center">
        <img ngSrc="lusa-logo.webp" alt="Lusa" width="131" height="44" priority class="h-11 w-auto" />
        <div>
          <h1 class="text-xl font-semibold tracking-tight">Entrar no Painel SOS</h1>
          <p class="text-muted-foreground text-sm">Doações, campanhas e integrações</p>
        </div>
      </div>

      <form class="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-6 shadow-sm ring-1" (submit)="submit($event)" novalidate>
        <div class="flex flex-col gap-1.5">
          <label hlmLabel for="email">E-mail</label>
          <div class="relative">
            <ng-icon name="lucideMail" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
            <input
              hlmInput
              id="email"
              type="email"
              autocomplete="username"
              class="w-full ps-8"
              required
              [value]="email()"
              (input)="email.set($any($event.target).value)"
              [attr.aria-invalid]="!!error() || null"
            />
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <label hlmLabel for="password">Senha</label>
          <div class="relative">
            <ng-icon name="lucideLock" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
            <input
              hlmInput
              id="password"
              [type]="showPassword() ? 'text' : 'password'"
              autocomplete="current-password"
              class="w-full ps-8 pe-9"
              required
              [value]="password()"
              (input)="password.set($any($event.target).value)"
              [attr.aria-invalid]="!!error() || null"
            />
            <button
              type="button"
              class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 outline-none focus-visible:ring-2"
              [attr.aria-label]="showPassword() ? 'Ocultar senha' : 'Mostrar senha'"
              (click)="showPassword.set(!showPassword())"
            >
              <ng-icon [name]="showPassword() ? 'lucideEyeOff' : 'lucideEye'" />
            </button>
          </div>
        </div>
        <label class="flex items-center gap-2 text-sm">
          <hlm-checkbox [checked]="remember()" (checkedChange)="remember.set(!!$event)" />
          Permanecer conectado por 30 dias
        </label>

        @if (error()) {
          <p class="text-destructive text-sm" role="alert">{{ error() }}</p>
        }

        <button hlmBtn type="submit" class="w-full" [disabled]="loading()">
          @if (loading()) {
            <ng-icon name="lucideLoaderCircle" class="animate-spin" /> Entrando…
          } @else {
            Entrar
          }
        </button>
      </form>

      @if (mockMode) {
        <div class="bg-card ring-foreground/10 mt-4 rounded-xl p-4 text-sm ring-1">
          <p class="font-medium">Ambiente de demonstração</p>
          <p class="text-muted-foreground text-xs">Backend simulado no navegador. Senha de todos: <code class="font-mono">Demo&#64;2026</code></p>
          <ul class="mt-3 flex flex-col gap-1">
            @for (u of demoUsers; track u.email) {
              <li>
                <button
                  type="button"
                  class="hover:bg-muted flex w-full flex-col rounded-md px-2 py-1.5 text-start"
                  (click)="fill(u.email)"
                >
                  <span class="font-mono text-xs">{{ u.email }}</span>
                  <span class="text-muted-foreground text-xs">{{ u.role }}</span>
                </button>
              </li>
            }
          </ul>
        </div>
      }
      <p class="text-muted-foreground mt-6 text-center text-xs">© 2026 — Lusa Brasil</p>
    </div>
  `,
})
export class LoginPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly mockMode = inject(MOCK_MODE);
  protected readonly demoUsers = DEMO_USERS;

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly remember = signal(true);
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected fill(email: string): void {
    this.email.set(email);
    this.password.set('Demo@2026');
    this.error.set(null);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const email = this.email().trim();
    if (!email || !this.password()) {
      this.error.set('Preencha e-mail e senha.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.session.login(email, this.password(), this.remember());
      await this.router.navigateByUrl(safeRedirectPath(this.route.snapshot.queryParamMap.get('redirect')));
    } catch (err) {
      const e = toApiError(err);
      this.error.set(
        e.code === 'unauthorized'
          ? 'E-mail ou senha incorretos.'
          : e.code === 'network' || e.code === 'timeout'
            ? 'Não foi possível conectar ao servidor.'
            : e.message,
      );
    } finally {
      this.loading.set(false);
    }
  }
}
