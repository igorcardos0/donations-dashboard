import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';

/**
 * Alertas: tudo o que é alerta e monitoramento num lugar só — a Central (o que
 * a Sentinela abriu), os Lançamentos em observação e o "O que vigiar" (o que
 * cada projeto vigia e o que vai para o Telegram).
 */
@Component({
  selector: 'app-alerts-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <nav aria-label="Alertas e monitoramento">
      <!-- Se as abas não couberem em 375px, a faixa rola na horizontal, a página não. -->
      <ul class="-mx-1 flex gap-1 overflow-x-auto border-b px-1">
        @for (t of tabs; track t.path) {
          <li class="shrink-0">
            <a
              [routerLink]="t.path"
              [queryParams]="{ projeto: projeto() }"
              routerLinkActive
              [routerLinkActiveOptions]="{ paths: 'exact', queryParams: 'ignored', matrixParams: 'ignored', fragment: 'ignored' }"
              #rla="routerLinkActive"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              class="focus-visible:ring-ring/50 -mb-px block border-b-2 px-2.5 py-2 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2 sm:px-3"
              [class]="rla.isActive ? 'border-foreground text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent'"
            >
              {{ t.label }}
            </a>
          </li>
        }
      </ul>
    </nav>
    <router-outlet />
  `,
})
export class AlertsShell {
  private readonly route = inject(ActivatedRoute);

  protected readonly tabs = [
    { path: '/alertas', label: 'Alertas' },
    { path: '/alertas/lancamentos', label: 'Lançamentos' },
    { path: '/alertas/vigiar', label: 'O que vigiar' },
  ];

  /** O filtro de projeto vai junto de uma aba para a outra. */
  private readonly query = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('projeto'))), { initialValue: null });
  protected readonly projeto = computed(() => this.query() || null);
}
