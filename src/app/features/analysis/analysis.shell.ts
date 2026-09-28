import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessionService } from '@core/auth/session.service';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';

/** Análise: Conversão (banco) e Comportamento (Microsoft Clarity), cada uma com a sua permissão. */
@Component({
  selector: 'app-analysis-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  host: { class: 'flex flex-col gap-5' },
  template: `
    @if (tabs().length > 1) {
      <nav aria-label="Tipo de análise">
        <!-- Três abas não cabem em 375px: a faixa rola na horizontal, a página não. -->
        <ul class="-mx-1 flex gap-1 overflow-x-auto border-b px-1">
          @for (t of tabs(); track t.path) {
            <li class="shrink-0">
              <a
                [routerLink]="t.path"
                routerLinkActive
                #rla="routerLinkActive"
                [attr.aria-current]="rla.isActive ? 'page' : null"
                class="focus-visible:ring-ring/50 -mb-px block border-b-2 px-2.5 py-2 text-sm sm:px-3 font-medium whitespace-nowrap outline-none focus-visible:ring-2"
                [class]="rla.isActive ? 'border-foreground text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent'"
              >
                @if (t.short) {
                  <span class="sm:hidden">{{ t.short }}</span><span class="hidden sm:inline">{{ t.label }}</span>
                } @else {
                  {{ t.label }}
                }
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
  /** A aba Lançamentos só aparece quando o servidor já tem a Sentinela (config.json → features.sentinel). */
  private readonly sentinel = inject(RUNTIME_CONFIG).features.sentinel;

  protected readonly tabs = computed(() =>
    [
      { path: 'conversao', label: 'Conversão', short: null, perm: 'metricas.view', on: true },
      // No celular, o rótulo curto deixa as três abas visíveis sem rolar.
      { path: 'comportamento', label: 'Comportamento na página', short: 'Comportamento', perm: 'clarity.view', on: true },
      { path: 'lancamentos', label: 'Lançamentos', short: null, perm: 'alertas.view', on: this.sentinel },
    ].filter((t) => t.on && this.session.can(t.perm)),
  );
}
