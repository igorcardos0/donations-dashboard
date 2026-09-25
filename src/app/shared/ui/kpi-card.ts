import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowDownRight, lucideArrowUpRight, lucideInfo, lucideMinus } from '@ng-icons/lucide';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import { formatPct } from '@domain/money';

/**
 * Indicador (stat tile). Valor grande, contexto numa linha e variação vs período
 * anterior com ícone + texto (nunca só cor).
 */
@Component({
  selector: 'app-kpi-card',
  imports: [NgIcon, HlmSkeleton, HlmTooltip],
  providers: [provideIcons({ lucideArrowUpRight, lucideArrowDownRight, lucideMinus, lucideInfo })],
  host: {
    class: 'bg-card text-card-foreground ring-foreground/10 flex min-w-0 flex-col gap-2 rounded-xl p-4 ring-1',
    '[attr.aria-busy]': 'loading()',
  },
  template: `
    <div class="text-muted-foreground flex items-center gap-1.5 text-sm">
      <span class="truncate">{{ label() }}</span>
      @if (hint()) {
        <button
          type="button"
          class="hover:text-foreground focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-2"
          [hlmTooltip]="hint()!"
          [attr.aria-label]="'Sobre ' + label() + ': ' + hint()"
        >
          <ng-icon name="lucideInfo" class="text-[14px]" />
        </button>
      }
    </div>
    @if (loading()) {
      <hlm-skeleton class="h-8 w-28" />
      <hlm-skeleton class="h-4 w-40" />
    } @else {
      <div class="text-[1.75rem] leading-none font-semibold tracking-tight">{{ value() }}</div>
      <div class="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        @if (deltaText(); as d) {
          <span class="inline-flex items-center gap-0.5 font-medium" [class]="deltaClass()">
            <ng-icon [name]="deltaIcon()" class="text-[14px]" />{{ d }}
          </span>
          <span class="text-muted-foreground">{{ deltaLabel() }}</span>
        }
        @if (sub()) {
          <span class="text-muted-foreground line-clamp-2 w-full">{{ sub() }}</span>
        }
      </div>
    }
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input<string>('—');
  readonly sub = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly loading = input(false);
  /** Variação: % (pct) ou pontos percentuais (pp). */
  readonly delta = input<number | null>(null);
  readonly deltaUnit = input<'pct' | 'pp'>('pct');
  readonly deltaLabel = input<string>('');
  /** true quando subir é ruim (ex.: pendentes). */
  readonly invert = input(false);

  protected readonly deltaText = computed(() => {
    const d = this.delta();
    if (d == null || !Number.isFinite(d)) return null;
    const sign = d > 0 ? '+' : d < 0 ? '−' : '';
    const abs = Math.abs(d);
    return this.deltaUnit() === 'pp'
      ? `${sign}${formatPct(abs).replace('%', '')} p.p.`
      : `${sign}${formatPct(abs, abs >= 100 ? 0 : 1)}`;
  });
  protected readonly deltaIcon = computed(() => {
    const d = this.delta() ?? 0;
    return Math.abs(d) < 0.05 ? 'lucideMinus' : d > 0 ? 'lucideArrowUpRight' : 'lucideArrowDownRight';
  });
  protected readonly deltaClass = computed(() => {
    const d = this.delta() ?? 0;
    if (Math.abs(d) < 0.05) return 'text-muted-foreground';
    const good = this.invert() ? d < 0 : d > 0;
    return good ? 'text-status-good-text' : 'text-destructive';
  });
}
