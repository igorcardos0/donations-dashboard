import { Component, computed, input } from '@angular/core';
import type { MetricDimension } from '@core/models';
import { OUT_OF_BASE, formatIndex } from '@domain/analysis';
import { formatCents, formatInt, formatPct } from '@domain/money';

/** Tabela de uma dimensão (navegador, dispositivo...) com a barra de conversão. */
@Component({
  selector: 'app-dimension-table',
  host: { class: 'flex flex-col gap-3' },
  template: `
    <p class="text-muted-foreground text-sm">{{ dimension().hint }}</p>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[56rem] text-sm">
        <caption class="sr-only">Conversão por {{ dimension().label.toLowerCase() }}</caption>
        <thead>
          <tr class="text-muted-foreground border-b text-left text-xs">
            <th scope="col" class="sticky-first-col py-2 pe-3 font-medium">{{ dimension().label }}</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">Leads</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">% do tráfego</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">Doações</th>
            <th scope="col" class="w-56 py-2 pe-3 font-medium">Conversão</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">vs média</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">Ticket médio</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">Receita</th>
            <th scope="col" class="py-2 text-right font-medium">Doações perdidas</th>
          </tr>
        </thead>
        <tbody class="tabular">
          @for (r of dimension().rows; track r.value) {
            @let out = outOfBase(r.value);
            <tr class="border-b last:border-0" [class.text-muted-foreground]="out">
              <th scope="row" class="sticky-first-col py-2 pe-3 text-left font-medium">
                {{ r.label }}
                @if (r.lowSample) {
                  <span class="bg-status-warning/15 ms-1 rounded px-1.5 py-px text-[11px] font-normal" title="Menos de 30 leads — taxa não confiável">poucos dados</span>
                }
              </th>
              <td class="py-2 pe-3 text-right">{{ int(r.records) }}</td>
              <td class="py-2 pe-3 text-right">{{ out ? '—' : pct(r.share) }}</td>
              <td class="py-2 pe-3 text-right">{{ int(r.paid) }}</td>
              <td class="py-2 pe-3">
                <div class="flex items-center gap-2">
                  <div class="bg-muted h-1.5 flex-1 overflow-hidden rounded-full" aria-hidden="true">
                    <div
                      class="h-full rounded-full"
                      [class]="out ? 'bg-muted-foreground/50' : r.conversion >= base() ? 'bg-status-good' : 'bg-status-serious'"
                      [style.width.%]="barWidth(r.conversion)"
                    ></div>
                  </div>
                  <span class="w-14 text-right">{{ pct(r.conversion) }}</span>
                </div>
              </td>
              <td class="py-2 pe-3 text-right" [class]="out ? '' : r.index >= 1 ? 'text-status-good-text' : 'text-status-serious-text'">
                {{ out ? '—' : index(r.index) }}
              </td>
              <td class="py-2 pe-3 text-right">{{ r.paid ? money(r.ticketCents) : '—' }}</td>
              <td class="py-2 pe-3 text-right">{{ money(r.valueCents) }}</td>
              <td class="py-2 text-right">{{ !out && r.potentialPaid > 0 ? '+' + int(r.potentialPaid) : '—' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <p class="text-muted-foreground text-xs leading-relaxed">
      <strong class="text-foreground font-medium">vs média</strong>: quanto a taxa está acima ou abaixo da média do projeto ({{ pct(base()) }}).
      <strong class="text-foreground font-medium">Doações perdidas</strong>: quantas a mais viriam se esse tráfego convertesse na média. O mesmo lead aparece em
      várias abas (é celular <em>e</em> Instagram <em>e</em> Android) — para somar perdas, use Oportunidades.
    </p>
  `,
})
export class DimensionTable {
  readonly dimension = input.required<MetricDimension>();
  readonly base = input.required<number>();
  readonly currency = input('BRL');

  private readonly maxConv = computed(() =>
    Math.max(this.base(), 0.0001, ...this.dimension().rows.filter((r) => !OUT_OF_BASE(r.value)).map((r) => r.conversion)),
  );
  protected outOfBase = OUT_OF_BASE;
  protected index = formatIndex;
  protected barWidth(conv: number): number {
    return Math.min(100, (conv / this.maxConv()) * 100);
  }
  protected readonly pct = (v: number) => formatPct(v * 100);
  protected readonly int = formatInt;
  protected money(cents: number): string {
    return formatCents(cents, this.currency());
  }
}
