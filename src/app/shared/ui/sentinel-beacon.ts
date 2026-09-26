import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideTriangleAlert } from '@ng-icons/lucide';
import { SentinelStore } from '@core/sentinel/sentinel.store';

/**
 * Farol da Sentinela num projeto (docs/futuro/03 §3): verde, amarelo ou
 * vermelho. Cor nunca sozinha — sempre com ícone e texto, para passar no AXE e
 * para quem não distingue as cores.
 */
@Component({
  selector: 'app-sentinel-beacon',
  imports: [NgIcon, RouterLink],
  providers: [provideIcons({ lucideCircleCheck, lucideTriangleAlert })],
  host: { class: 'contents' },
  template: `
    @if (level(); as lv) {
      @if (asLink()) {
        <a
          class="relative z-10 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap"
          [class]="tone()"
          [routerLink]="['/alertas']"
          [queryParams]="{ projeto: slug() }"
        >
          <ng-icon [name]="lv === 'ok' ? 'lucideCircleCheck' : 'lucideTriangleAlert'" class="text-[12px]" aria-hidden="true" />{{ text() }}
        </a>
      } @else {
        <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" [class]="tone()">
          <ng-icon [name]="lv === 'ok' ? 'lucideCircleCheck' : 'lucideTriangleAlert'" class="text-[12px]" aria-hidden="true" />{{ text() }}
        </span>
      }
    }
  `,
})
export class SentinelBeacon {
  readonly slug = input.required<string>();
  /** Vira link para a Central. Em cartão com link que cobre tudo, use `false`. */
  readonly asLink = input(true);

  private readonly store = inject(SentinelStore);

  /** `null` esconde o farol: sem permissão, sem dado ainda ou vigia desligado. */
  protected readonly level = computed(() => (this.store.off() ? null : this.store.projectLevel(this.slug())));

  protected readonly text = computed(() => {
    const n = this.store.openFor(this.slug());
    if (this.level() === 'ok') return 'Sem alertas';
    return n === 1 ? '1 alerta' : `${n} alertas`;
  });

  protected readonly tone = computed(() => {
    switch (this.level()) {
      case 'critical':
        return 'bg-destructive/12 text-destructive hover:bg-destructive/20';
      case 'warning':
        return 'bg-status-serious/15 text-status-serious-text hover:bg-status-serious/25';
      default:
        return 'bg-status-good/12 text-status-good-text hover:bg-status-good/20';
    }
  });
}
