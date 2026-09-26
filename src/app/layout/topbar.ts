import { Component, inject, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMoon, lucideSearch, lucideSun } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmKbd } from '@spartan-ng/helm/kbd';
import { HlmSidebarTrigger } from '@spartan-ng/helm/sidebar';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import { ProjectsStore } from '@core/project/projects.store';
import { ThemeService } from '@core/theme/theme.service';
import { AlertsBell } from './alerts-bell';
import { LiveIndicator } from './live-indicator';
import { ProjectSwitcher } from './project-switcher';
import { UserMenu } from './user-menu';

@Component({
  selector: 'app-topbar',
  imports: [HlmButton, HlmKbd, HlmSidebarTrigger, HlmTooltip, NgIcon, AlertsBell, LiveIndicator, ProjectSwitcher, UserMenu],
  providers: [provideIcons({ lucideSearch, lucideSun, lucideMoon })],
  host: {
    class:
      'bg-background/85 supports-backdrop-filter:bg-background/70 sticky top-0 z-20 flex h-14 shrink-0 items-center gap-1 border-b px-2 backdrop-blur sm:gap-2 sm:px-4',
  },
  template: `
    <!-- O texto acessível vem de srOnlyText (renderizado dentro do botão pelo componente). -->
    <!-- eslint-disable-next-line @angular-eslint/template/elements-content -->
    <button hlmSidebarTrigger srOnlyText="Abrir ou recolher o menu" class="-ms-1"></button>
    <span class="bg-border mx-1 hidden h-5 w-px sm:block" aria-hidden="true"></span>
    @if (projects.items().length) {
      <app-project-switcher />
    }
    <div class="min-w-0 flex-1"></div>
    <app-live-indicator />
    <button
      hlmBtn
      variant="outline"
      size="sm"
      type="button"
      class="text-muted-foreground hidden w-56 justify-start font-normal md:inline-flex"
      (click)="openPalette.emit()"
    >
      <ng-icon name="lucideSearch" />
      <span class="flex-1 text-start">Buscar ou ir para…</span>
      <kbd hlmKbd>Ctrl K</kbd>
    </button>
    <button hlmBtn variant="ghost" size="icon" type="button" class="md:hidden" aria-label="Buscar" (click)="openPalette.emit()">
      <ng-icon name="lucideSearch" />
    </button>
    <app-alerts-bell />
    <button
      hlmBtn
      variant="ghost"
      size="icon"
      type="button"
      class="hidden sm:inline-flex"
      [hlmTooltip]="theme.resolved() === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'"
      [attr.aria-label]="theme.resolved() === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'"
      (click)="theme.toggle()"
    >
      <ng-icon [name]="theme.resolved() === 'dark' ? 'lucideSun' : 'lucideMoon'" />
    </button>
    <app-user-menu />
  `,
})
export class Topbar {
  protected readonly theme = inject(ThemeService);
  protected readonly projects = inject(ProjectsStore);
  readonly openPalette = output<void>();
}
