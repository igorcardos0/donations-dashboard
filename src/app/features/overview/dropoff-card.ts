import { Component, computed, input } from '@angular/core';
import type { FunnelDropoffSummary } from '@core/models';
import { formatInt, formatPct } from '@domain/money';

/**
 * "Onde o Pix parou": checkouts que geraram o Pix e não pagaram, pelo estágio
 * mais avançado que alcançaram. Rampa ordinal azul (etapas em ordem).
 * Usa o FunnelDropoffSummary que o backend já calcula e o painel antigo ignorava.
 */
@Component({
  selector: 'app-dropoff-card',
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-sm font-medium">Onde o Pix parou</h2>
      <p class="text-muted-foreground text-xs">Checkouts que geraram o Pix e ainda não pagaram, pela última etapa alcançada.</p>
    </div>
    @if (!data() || data()!.total === 0) {
      <p class="text-muted-foreground py-6 text-center text-sm">
        {{ data() ? 'Nenhum Pix em aberto no período.' : 'O site deste projeto ainda não envia a jornada do doador.' }}
      </p>
    } @else {
      <ul class="flex flex-col gap-3">
        @for (row of rows(); track row.key) {
          <li class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
            <span class="truncate">{{ row.label }}</span>
            <span class="tabular text-muted-foreground text-xs">{{ int(row.value) }} · {{ pct(row.pct) }}</span>
            <div class="bg-muted col-span-2 h-2 overflow-hidden rounded-full">
              <div class="h-full rounded-full" [style.width.%]="row.pct" [style.background]="row.color"></div>
            </div>
          </li>
        }
      </ul>
      <p class="text-muted-foreground text-xs">{{ int(data()!.total) }} Pix gerados sem pagamento.</p>
    }
  `,
})
export class DropoffCard {
  readonly data = input<FunnelDropoffSummary | undefined>(undefined);

  protected readonly rows = computed(() => {
    const d = this.data();
    if (!d || !d.total) return [];
    const pct = (n: number) => (n / d.total) * 100;
    return [
      { key: 'neverCopied', label: 'Não copiou o código', value: d.neverCopied, color: 'var(--ordinal-1)' },
      { key: 'copiedStayed', label: 'Copiou e ficou na página', value: d.copiedStayed, color: 'var(--ordinal-2)' },
      { key: 'leftPending', label: 'Saiu para pagar e não voltou', value: d.leftPending, color: 'var(--ordinal-3)' },
      { key: 'cameBackUnpaid', label: 'Voltou sem pagar', value: d.cameBackUnpaid, color: 'var(--ordinal-4)' },
    ].map((r) => ({ ...r, pct: pct(r.value) }));
  });

  protected int = formatInt;
  protected pct = (v: number) => formatPct(v);
}
