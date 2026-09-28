import { Component, ElementRef, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock } from '@ng-icons/lucide';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { SessionService } from '@core/auth/session.service';
import { PageHeader } from '@shared/ui/page-header';
import { ErrorState } from '@shared/ui/states';
import { SETTINGS_SECTIONS } from './sections';
import { SettingsStore } from './settings.store';

/** Configurações do projeto: navegação por seção (sub-rotas) + conteúdo da seção. */
@Component({
  selector: 'app-settings-page',
  imports: [PageHeader, RouterLink, RouterLinkActive, RouterOutlet, HlmSkeleton, ErrorState, NgIcon],
  providers: [SettingsStore, provideIcons({ lucideLock })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header title="Configurações" [eyebrow]="store.ctx.project()?.name ?? null" description="Como este projeto recebe, identifica e envia as doações." />

    @if (!store.canEdit()) {
      <p class="bg-muted text-muted-foreground flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
        <ng-icon name="lucideLock" aria-hidden="true" /> Somente leitura: você não tem permissão para editar projetos.
      </p>
    }

    <div class="flex flex-col gap-5 lg:flex-row lg:items-start">
      <nav aria-label="Seções das configurações" class="lg:sticky lg:top-20 lg:w-52 lg:shrink-0">
        <ul class="-mx-1 flex gap-1 overflow-x-auto border-b px-1 lg:mx-0 lg:flex-col lg:border-b-0 lg:px-0">
          @for (s of sections; track s.path) {
            <li class="shrink-0" [class.lg:ps-3]="s.sub">
              <a
                [routerLink]="s.path"
                routerLinkActive
                [routerLinkActiveOptions]="exact"
                #rla="routerLinkActive"
                [attr.aria-current]="rla.isActive ? 'page' : null"
                class="focus-visible:ring-ring/50 -mb-px block border-b-2 px-2.5 py-2 text-sm sm:px-3 font-medium whitespace-nowrap outline-none focus-visible:ring-2 lg:mb-0 lg:rounded-lg lg:border-b-0"
                [class]="rla.isActive ? 'border-foreground text-foreground lg:bg-muted' : 'text-muted-foreground hover:text-foreground lg:hover:bg-muted/60 border-transparent'"
              >
                {{ s.label }}
              </a>
            </li>
          }
        </ul>
      </nav>

      <div class="min-w-0 flex-1">
        @if (store.status() === 'error') {
          <div class="rounded-xl border"><app-error-state [error]="store.error()" (retry)="store.load()" /></div>
        } @else if (!store.funnel()) {
          <div class="flex flex-col gap-4" aria-busy="true" aria-label="Carregando configurações">
            <hlm-skeleton class="h-6 w-48" />
            <hlm-skeleton class="h-40 w-full rounded-xl" />
            <hlm-skeleton class="h-40 w-full rounded-xl" />
          </div>
        } @else {
          <router-outlet />
        }
      </div>
    </div>
  `,
})
export class SettingsPage {
  protected readonly store = inject(SettingsStore);
  private readonly session = inject(SessionService);
  protected readonly sections = SETTINGS_SECTIONS.filter((s) => !s.anyOf || this.session.canAny(s.anyOf));
  protected readonly exact = { paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' } as const;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // No celular o menu de seções rola na horizontal: mantém a seção atual à vista.
    const reveal = () =>
      setTimeout(() => this.host.nativeElement.querySelector('nav a[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    afterNextRender(reveal);
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(reveal);
  }
}
