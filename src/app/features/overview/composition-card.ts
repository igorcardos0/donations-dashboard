import { Component, computed, input, signal } from '@angular/core';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import type { PaidBreakdownSummary } from '@core/models';
import { composition, feeCoveredShare } from '@domain/kpis';
import { formatCents, formatInt, formatPct } from '@domain/money';

const SLICE_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];

/** Composição das doações pagas: barra 100% com rótulos diretos + linha de taxa. */
@Component({
  selector: 'app-composition-card',
  imports: [HlmToggleGroupImports],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div class="flex items-center gap-2">
      <h2 class="flex-1 text-sm font-medium">Composição das doações pagas</h2>
      <hlm-toggle-group type="single" size="sm" variant="outline" [value]="mode()" (valueChange)="setMode($event)" aria-label="Medida">
        <button hlmToggleGroupItem value="value">Valor</button>
        <button hlmToggleGroupItem value="count">Quantidade</button>
      </hlm-toggle-group>
    </div>
    @if (!data() || data()!.paidTotal === 0) {
      <p class="text-muted-foreground py-6 text-center text-sm">Nenhuma doação paga no período.</p>
    } @else {
      <div class="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" [attr.aria-label]="ariaLabel()">
        @for (s of slices(); track s.key) {
          @if (share(s) > 0) {
            <div class="h-full first:rounded-s-full last:rounded-e-full" [style.width.%]="share(s)" [style.background]="s.color"></div>
          }
        }
      </div>
      <ul class="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
        @for (s of slices(); track s.key) {
          <li class="flex items-start gap-2">
            <span class="mt-1 size-2.5 shrink-0 rounded-sm" [style.background]="s.color" aria-hidden="true"></span>
            <span class="min-w-0">
              <span class="block truncate">{{ s.label }}</span>
              <span class="text-muted-foreground tabular block text-xs">
                {{ pct(share(s)) }} · {{ mode() === 'value' ? cents(s.valueCents) : int(s.count) + ' doações' }}
              </span>
            </span>
          </li>
        }
      </ul>
      <p class="text-muted-foreground border-t pt-3 text-xs">
        Taxa coberta pelo doador em <strong class="text-foreground">{{ pct(feeShare()) }}</strong> das doações ·
        {{ cents(data()!.feeValueCents) }} em taxas (R$ 4,99 cada).
      </p>
    }
  `,
})
export class CompositionCard {
  readonly data = input<PaidBreakdownSummary | undefined>(undefined);
  readonly currency = input('BRL');
  protected readonly mode = signal<'value' | 'count'>('value');

  protected readonly slices = computed(() =>
    this.data() ? composition(this.data()!).map((s, i) => ({ ...s, color: SLICE_COLORS[i] })) : [],
  );
  protected readonly feeShare = computed(() => (this.data() ? feeCoveredShare(this.data()!) : null));
  protected readonly ariaLabel = computed(() =>
    this.slices()
      .map((s) => `${s.label}: ${formatPct(this.share(s))}`)
      .join('; '),
  );

  protected setMode(v: unknown): void {
    if (v === 'value' || v === 'count') this.mode.set(v);
  }
  protected share(s: { pctCount: number; pctValue: number }): number {
    return this.mode() === 'value' ? s.pctValue : s.pctCount;
  }
  protected pct = (v: number | null) => formatPct(v);
  protected int = formatInt;
  protected cents = (v: number) => formatCents(v, this.currency());
}
