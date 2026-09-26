import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { ProjectContext } from '@core/project/project-context';
import { SentinelStore } from '@core/sentinel/sentinel.store';

/**
 * Faixa de crítico (docs/futuro/03 §3): enquanto houver alerta crítico aberto
 * no projeto atual, ela fica no topo do conteúdo. `role="status"` e não `alert`:
 * `alert` interromperia o leitor de tela a cada troca de página, e o estado já
 * estava lá antes de a pessoa chegar.
 */
@Component({
  selector: 'app-critical-banner',
  imports: [NgIcon, RouterLink],
  providers: [provideIcons({ lucideTriangleAlert })],
  template: `
    @if (show()) {
      <div class="bg-destructive/12 text-destructive border-destructive/40 mb-4 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm" role="status">
        <ng-icon name="lucideTriangleAlert" class="shrink-0" aria-hidden="true" />
        <span class="font-medium">{{ message() }}</span>
        <a class="underline" [routerLink]="['/alertas']" [queryParams]="{ projeto: slug() }">Ver na Central de alertas</a>
      </div>
    }
  `,
})
export class CriticalBanner {
  private readonly store = inject(SentinelStore);
  private readonly ctx = inject(ProjectContext);

  protected readonly slug = computed(() => this.ctx.slug());
  protected readonly show = computed(() => {
    const slug = this.slug();
    return !!slug && !this.store.off() && this.store.projectLevel(slug) === 'critical';
  });
  protected readonly message = computed(() => {
    const n = this.store.openFor(this.slug() ?? '');
    return n === 1 ? 'Um alerta crítico aberto neste projeto.' : `${n} alertas abertos neste projeto, com pelo menos um crítico.`;
  });
}
