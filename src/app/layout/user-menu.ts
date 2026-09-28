import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideLogOut, lucideMonitor, lucideMonitorSmartphone, lucideMoon, lucideSun, lucideUser } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { SessionService } from '@core/auth/session.service';
import { InstallService } from '@core/pwa/install.service';
import { ThemeService, type ThemePreference } from '@core/theme/theme.service';

@Component({
  selector: 'app-user-menu',
  imports: [HlmButton, HlmDropdownMenuImports, NgIcon],
  providers: [provideIcons({ lucideUser, lucideLogOut, lucideSun, lucideMoon, lucideMonitor, lucideCheck, lucideMonitorSmartphone })],
  template: `
    <button hlmBtn variant="ghost" size="icon" [hlmDropdownMenuTrigger]="menu" align="end" aria-label="Menu do usuário">
      <span class="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full text-xs font-semibold">
        {{ initials() }}
      </span>
    </button>
    <ng-template #menu>
      <hlm-dropdown-menu class="w-60">
        <hlm-dropdown-menu-label class="flex flex-col gap-0.5">
          <span class="truncate text-sm font-medium">{{ session.user()?.name ?? 'Usuário' }}</span>
          <span class="text-muted-foreground truncate text-xs font-normal">{{ session.user()?.email }}</span>
          @if (session.isAdmin()) {
            <span class="text-muted-foreground text-xs font-normal">Administrador</span>
          }
        </hlm-dropdown-menu-label>
        <hlm-dropdown-menu-separator />
        <button hlmDropdownMenuItem (triggered)="router.navigateByUrl('/conta')">
          <ng-icon name="lucideUser" /> Minha conta
        </button>
        <hlm-dropdown-menu-separator />
        <hlm-dropdown-menu-label class="text-muted-foreground text-xs font-normal">Tema</hlm-dropdown-menu-label>
        @for (opt of themes; track opt.value) {
          <button hlmDropdownMenuItem (triggered)="theme.set(opt.value)">
            <ng-icon [name]="opt.icon" /> {{ opt.label }}
            @if (theme.preference() === opt.value) {
              <ng-icon name="lucideCheck" class="ms-auto" />
            }
          </button>
        }
        <hlm-dropdown-menu-separator />
        @if (install.available()) {
          <button hlmDropdownMenuItem (triggered)="install.install()">
            <ng-icon name="lucideMonitorSmartphone" /> Instalar o app
          </button>
        }
        <button hlmDropdownMenuItem (triggered)="session.logout()">
          <ng-icon name="lucideLogOut" /> Sair
        </button>
      </hlm-dropdown-menu>
    </ng-template>
  `,
})
export class UserMenu {
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  protected readonly router = inject(Router);
  protected readonly install = inject(InstallService);
  protected readonly themes: { value: ThemePreference; label: string; icon: string }[] = [
    { value: 'light', label: 'Claro', icon: 'lucideSun' },
    { value: 'dark', label: 'Escuro', icon: 'lucideMoon' },
    { value: 'system', label: 'Seguir o sistema', icon: 'lucideMonitor' },
  ];
  protected readonly initials = computed(() => {
    const u = this.session.user();
    const base = u?.name ?? u?.email ?? '?';
    return base
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
  });
}
