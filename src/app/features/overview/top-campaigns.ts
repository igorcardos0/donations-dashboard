import { Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight } from '@ng-icons/lucide';
import type { StatsGroup } from '@core/models';
import { campaignLabel } from '@domain/campaign-label';
import { formatInt, formatMoney, formatPct } from '@domain/money';

export interface CampaignRow {
  label: string;
  paid: number;
  value: number;
  conversion: number | null;
}

/** Top campanhas agrupadas pelo rótulo ("RESGATE LUNA CBO 12"). Clique filtra Doações. */
@Component({
  selector: 'app-top-campaigns',
  imports: [NgIcon],
  providers: [provideIcons({ lucideArrowRight })],
  host: { class: 'flex flex-col gap-3' },
  template: `
    <h2 class="text-sm font-medium">Campanhas que mais arrecadaram</h2>
    @if (!rows().length) {
      <p class="text-muted-foreground py-6 text-center text-sm">Nenhuma campanha com doações no período.</p>
    } @else {
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <caption class="sr-only">Campanhas por valor arrecadado</caption>
          <thead>
            <tr class="text-muted-foreground text-left text-xs">
              <th class="py-2 pe-3 font-medium">Campanha</th>
              <th class="py-2 pe-3 text-right font-medium">Pagos</th>
              <th class="py-2 pe-3 font-medium">Arrecadado</th>
              <th class="py-2 text-right font-medium">Conversão</th>
            </tr>
          </thead>
          <tbody class="tabular">
            @for (r of rows(); track r.label) {
              <tr class="group hover:bg-muted/50 cursor-pointer border-t" (click)="open.emit(r.label)">
                <td class="max-w-[16rem] py-2 pe-3">
                  <button type="button" class="flex w-full items-center gap-1 truncate text-start font-medium outline-none focus-visible:underline" [attr.aria-label]="'Ver doações da campanha ' + r.label">
                    <span class="truncate">{{ r.label }}</span>
                    <ng-icon name="lucideArrowRight" class="text-muted-foreground shrink-0 opacity-0 group-hover:opacity-100" />
                  </button>
                </td>
                <td class="py-2 pe-3 text-right">{{ int(r.paid) }}</td>
                <td class="min-w-40 py-2 pe-3">
                  <div class="flex items-center gap-2">
                    <div class="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
                      <div class="h-full rounded-full bg-[var(--chart-2)]" [style.width.%]="(r.value / max()) * 100"></div>
                    </div>
                    <span class="w-24 text-right">{{ money(r.value) }}</span>
                  </div>
                </td>
                <td class="py-2 text-right">{{ pct(r.conversion) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
})
export class TopCampaigns {
  readonly groups = input<StatsGroup[] | undefined>(undefined);
  readonly currency = input('BRL');
  readonly limit = input(5);
  readonly open = output<string>();

  protected readonly rows = computed<CampaignRow[]>(() => {
    const byLabel = new Map<string, { paid: number; funnel: number; ic: number; value: number }>();
    for (const g of this.groups() ?? []) {
      const label = campaignLabel(g.key);
      if (!label) continue;
      const acc = byLabel.get(label) ?? { paid: 0, funnel: 0, ic: 0, value: 0 };
      acc.paid += g.paidCount;
      acc.funnel += g.paidFunnelCount;
      acc.ic += g.icCount;
      acc.value += g.paidValue;
      byLabel.set(label, acc);
    }
    return [...byLabel.entries()]
      .map(([label, a]) => ({
        label,
        paid: a.paid,
        value: a.value,
        conversion: a.ic + a.funnel > 0 ? (a.funnel / (a.ic + a.funnel)) * 100 : null,
      }))
      .filter((r) => r.paid > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, this.limit());
  });
  protected readonly max = computed(() => Math.max(1, ...this.rows().map((r) => r.value)));
  protected int = formatInt;
  protected pct = (v: number | null) => formatPct(v);
  protected money = (v: number) => formatMoney(v, this.currency());
}
