import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessionService } from '@core/auth/session.service';

/** Análise: Conversão (banco) e Comportamento (Microsoft Clarity), cada uma com a sua permissão. */
@Component({
  selector: 'app-analysis-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  host: { class: 'flex flex-col gap-5' },
  template: `
    @if (tabs().length > 1) {
      <nav aria-label="Tipo de análise">
        <ul class="flex gap-1 border-b">
          @for (t of tabs(); track t.path) {
            <li>
              <a
                [routerLink]="t.path"
                routerLinkActive
                #rla="routerLinkActive"
                [attr.aria-current]="rla.isActive ? 'page' : null"
                class="focus-visible:ring-ring/50 -mb-px block border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2"
                [class]="rla.isActive ? 'border-foreground text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent'"
              >
                {{ t.label }}
              </a>
            </li>
          }
        </ul>
      </nav>
    }
    <router-outlet />
  `,
})
export class AnalysisShell {
  private readonly session = inject(SessionService);

  protected readonly tabs = computed(() =>
    [
      { path: 'conversao', label: 'Conversão', perm: 'metricas.view' },
      { path: 'comportamento', label: 'Comportamento na página', perm: 'clarity.view' },
    ].filter((t) => this.session.can(t.perm)),
  );
}
