import { Component, computed, input } from '@angular/core';
import type { SegmentRow } from '@core/models';
import { comparisonOf, confidentGain, recoverableTotal } from '@domain/analysis';
import { formatCents, formatInt, formatPct } from '@domain/money';

/** "Oportunidades": públicos (origem × plataforma) que convertem abaixo do que deviam. */
@Component({
  selector: 'app-opportunities',
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div class="flex flex-col gap-1">
      <h2 class="text-base font-semibold" id="opp-title">Oportunidades</h2>
      <p class="text-muted-foreground text-sm">Cada lead conta em um público só, então o recuperável pode ser somado. Atacar de cima para baixo.</p>
    </div>

    <div class="bg-muted/40 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xl border p-4" aria-live="polite">
      <span class="text-muted-foreground text-sm">Recuperável estimado</span>
      @if (total().paid > 0) {
        <strong class="text-status-good-text text-2xl font-semibold">+{{ int(total().paid) }} doações</strong>
        <span class="tabular text-sm">≈ {{ money(total().valueCents) }} no período</span>
        <span class="text-muted-foreground w-full text-xs">{{ total().problems }} público(s) convertendo abaixo do que deviam.</span>
      } @else {
        <strong class="text-lg font-semibold">Nada relevante</strong>
        <span class="text-muted-foreground w-full text-xs">Nenhum público está perdendo de forma estatisticamente confiável neste período.</span>
      }
    </div>

    <div class="overflow-x-auto">
      <table class="w-full min-w-[52rem] text-sm" aria-labelledby="opp-title">
        <thead>
          <tr class="text-muted-foreground border-b text-left text-xs">
            <th scope="col" class="sticky-first-col py-2 pe-3 font-medium">Público (navegador · sistema)</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">Leads</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">Conversão</th>
            <th scope="col" class="py-2 pe-3 font-medium">Comparado com</th>
            <th scope="col" class="py-2 pe-3 text-right font-medium">Recuperável</th>
            <th scope="col" class="py-2 font-medium">O que fazer</th>
          </tr>
        </thead>
        <tbody class="tabular">
          @for (s of segments(); track s.key) {
            @let c = compare(s);
            @let g = gain(s);
            <tr class="border-b align-top last:border-0" [class.text-muted-foreground]="!s.action">
              <th scope="row" class="sticky-first-col py-2.5 pe-3 text-left font-medium">{{ s.label }}</th>
              <td class="py-2.5 pe-3 text-right">
                {{ int(s.records) }}
                <span class="text-muted-foreground block text-xs">{{ pct(s.share) }}</span>
              </td>
              <td class="py-2.5 pe-3 text-right">{{ pct(s.conversion) }}</td>
              <td class="py-2.5 pe-3">
                @if (c.delta) {
                  <span class="text-status-serious-text font-medium">{{ c.delta }}</span>
                }
                <span class="text-muted-foreground block text-xs">{{ c.detail }}</span>
              </td>
              <td class="py-2.5 pe-3 text-right">
                @if (g.paid > 0) {
                  <span class="text-status-good-text font-medium">+{{ int(g.paid) }}</span>
                  <span class="text-muted-foreground block text-xs">{{ money(g.valueCents) }}</span>
                } @else {
                  —
                }
              </td>
              <td class="max-w-sm py-2.5 text-sm leading-snug">{{ s.action ?? '—' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <p class="text-muted-foreground text-xs leading-relaxed">
      Juntos, os públicos listados cobrem {{ pct(coverage()) }} do tráfego; os com menos de 200 leads ficam de fora. A comparação preferida é com o
      <strong class="text-foreground font-medium">melhor navegador no mesmo sistema</strong>: mesmo aparelho, muda só o navegador — se converte menos, o problema
      é a página nesse navegador. <strong class="text-foreground font-medium">Confirmado</strong> = diferença real; <strong class="text-foreground font-medium">provável</strong> =
      quase certeza; <strong class="text-foreground font-medium">pode ser acaso</strong> = ignorar.
    </p>
  `,
})
export class Opportunities {
  readonly segments = input.required<SegmentRow[]>();
  readonly coverage = input.required<number>();
  readonly currency = input('BRL');

  protected readonly total = computed(() => recoverableTotal(this.segments()));
  protected gain = confidentGain;
  protected compare(s: SegmentRow) {
    return comparisonOf(s, this.pct);
  }
  protected readonly pct = (v: number) => formatPct(v * 100);
  protected readonly int = formatInt;
  protected money(cents: number): string {
    return formatCents(cents, this.currency());
  }
}
