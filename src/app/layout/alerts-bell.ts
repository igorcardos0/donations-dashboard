import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell, lucideBellOff } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import { SentinelStore } from '@core/sentinel/sentinel.store';

/**
 * Sino da Central de alertas (docs/futuro/03 §3). Só aparece para quem tem
 * `alertas.view` e com a Sentinela disponível no backend.
 */
@Component({
  selector: 'app-alerts-bell',
  imports: [HlmButton, HlmTooltip, NgIcon, RouterLink],
  providers: [provideIcons({ lucideBell, lucideBellOff })],
  template: `
    @if (store.available()) {
      <a hlmBtn variant="ghost" size="icon" routerLink="/alertas" class="relative" [hlmTooltip]="tip()" [attr.aria-label]="tip()">
        <ng-icon [name]="store.off() ? 'lucideBellOff' : 'lucideBell'" [class.text-muted-foreground]="store.off()" />
        @if (count() > 0 && !store.off()) {
          <span
            class="absolute -end-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-semibold"
            [class]="store.hasCritical() ? 'bg-destructive text-white' : 'bg-status-serious text-black'"
            aria-hidden="true"
            >{{ count() > 99 ? '99+' : count() }}</span
          >
        }
      </a>
    }
  `,
})
export class AlertsBell {
  protected readonly store = inject(SentinelStore);
  protected readonly count = computed(() => this.store.openCount());

  /** O número entra no rótulo: o selo é `aria-hidden` e não é lido sozinho. */
  protected readonly tip = computed(() => {
    if (this.store.off()) return 'Alertas — a Sentinela está desligada';
    const n = this.count();
    if (!n) return 'Alertas — nenhum aberto';
    return n === 1 ? 'Alertas — 1 aberto' : `Alertas — ${n} abertos`;
  });
}
