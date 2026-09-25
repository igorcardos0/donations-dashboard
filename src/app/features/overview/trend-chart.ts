import { Component, computed, inject, input, signal } from '@angular/core';
import { NgxEchartsDirective } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import type { RecordsStats } from '@core/models';
import { ThemeService } from '@core/theme/theme.service';
import { parseWall } from '@domain/dates';
import { formatInt, formatMoney, formatMoneyCompact } from '@domain/money';
import { readChartTokens } from '@shared/chart/chart-tokens';

type Mode = 'count' | 'value';

/**
 * Tendência no período: por hora (Hoje/Ontem) ou por dia. Em "Quantidade",
 * duas séries (checkouts e doações pagas) no MESMO eixo; em "Valor", só o
 * arrecadado — nunca eixo duplo. Tem visão em tabela para acessibilidade.
 */
@Component({
  selector: 'app-trend-chart',
  imports: [NgxEchartsDirective, HlmButton, HlmToggleGroupImports],
  host: { class: 'flex h-full flex-col gap-3' },
  template: `
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="flex-1 text-sm font-medium">Tendência {{ stats()?.bucket === 'hour' ? 'por hora' : 'por dia' }}</h2>
      <hlm-toggle-group type="single" size="sm" variant="outline" [value]="mode()" (valueChange)="setMode($event)" aria-label="Medida">
        <button hlmToggleGroupItem value="count">Quantidade</button>
        <button hlmToggleGroupItem value="value">Valor</button>
      </hlm-toggle-group>
      <button hlmBtn variant="ghost" size="sm" type="button" (click)="asTable.set(!asTable())" [attr.aria-pressed]="asTable()">
        {{ asTable() ? 'Ver gráfico' : 'Ver tabela' }}
      </button>
    </div>
    @if (asTable()) {
      <div class="max-h-72 overflow-auto rounded-lg border">
        <table class="w-full text-sm">
          <caption class="sr-only">Tendência do período</caption>
          <thead class="bg-muted/50 sticky top-0">
            <tr class="text-muted-foreground text-left text-xs">
              <th class="px-3 py-2 font-medium">{{ stats()?.bucket === 'hour' ? 'Hora' : 'Dia' }}</th>
              <th class="px-3 py-2 text-right font-medium">Checkouts iniciados</th>
              <th class="px-3 py-2 text-right font-medium">Doações pagas</th>
              <th class="px-3 py-2 text-right font-medium">Arrecadado</th>
            </tr>
          </thead>
          <tbody class="tabular">
            @for (p of stats()?.series ?? []; track p.t) {
              <tr class="border-t">
                <td class="px-3 py-1.5">{{ axisLabel(p.t) }}</td>
                <td class="px-3 py-1.5 text-right">{{ int(p.icCount + p.paidFunnelCount) }}</td>
                <td class="px-3 py-1.5 text-right">{{ int(p.paidCount) }}</td>
                <td class="px-3 py-1.5 text-right">{{ money(p.paidValue) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div echarts class="min-h-64 w-full flex-1 sm:min-h-72" [options]="options()" [autoResize]="true" role="img" [attr.aria-label]="ariaLabel()"></div>
    }
  `,
})
export class TrendChart {
  readonly stats = input<RecordsStats | undefined>(undefined);
  readonly currency = input('BRL');
  private readonly theme = inject(ThemeService);

  protected readonly mode = signal<Mode>('count');
  protected readonly asTable = signal(false);

  protected setMode(v: unknown): void {
    if (v === 'count' || v === 'value') this.mode.set(v);
  }

  protected int = formatInt;
  protected money = (v: number) => formatMoney(v, this.currency());

  protected axisLabel(t: string): string {
    const d = parseWall(t);
    if (this.stats()?.bucket === 'hour') return `${String(d.getUTCHours()).padStart(2, '0')}h`;
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
  }

  protected readonly ariaLabel = computed(() => {
    const s = this.stats();
    if (!s) return 'Gráfico de tendência carregando';
    const paid = s.series.reduce((n, p) => n + p.paidCount, 0);
    return `Gráfico de tendência com ${s.series.length} pontos; ${paid} doações pagas no período. Use "Ver tabela" para os valores.`;
  });

  protected readonly options = computed<EChartsCoreOption>(() => {
    this.theme.resolved();
    const t = readChartTokens();
    const s = this.stats();
    const points = s?.series ?? [];
    const labels = points.map((p) => this.axisLabel(p.t));
    const valueMode = this.mode() === 'value';
    const currency = this.currency();
    const series = valueMode
      ? [
          {
            name: 'Arrecadado',
            type: 'line',
            data: points.map((p) => p.paidValue),
            color: t.series[1],
            areaStyle: { opacity: 0.08 },
          },
        ]
      : [
          { name: 'Checkouts iniciados', type: 'line', data: points.map((p) => p.icCount + p.paidFunnelCount), color: t.series[0] },
          { name: 'Doações pagas', type: 'line', data: points.map((p) => p.paidCount), color: t.series[1] },
        ];
    return {
      animationDuration: 300,
      aria: { enabled: true },
      grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
      legend: {
        top: 0,
        left: 0,
        icon: 'roundRect',
        itemWidth: 12,
        itemHeight: 4,
        textStyle: { color: t.textMuted, fontSize: 12 },
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: t.axis } },
        backgroundColor: t.surface,
        borderColor: t.border,
        textStyle: { color: t.text, fontSize: 12 },
        valueFormatter: (v: number) => (valueMode ? formatMoney(v, currency) : formatInt(v)),
      },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: t.axis } },
        axisTick: { show: false },
        axisLabel: { color: t.muted, fontSize: 11, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        splitLine: { lineStyle: { color: t.grid } },
        axisLabel: {
          color: t.muted,
          fontSize: 11,
          formatter: (v: number) => (valueMode ? formatMoneyCompact(v, currency) : formatInt(v)),
        },
      },
      series: series.map((x) => ({
        ...x,
        smooth: 0.25,
        showSymbol: points.length <= 2,
        symbolSize: 8,
        lineStyle: { width: 2 },
        emphasis: { focus: 'series' },
      })),
    };
  });
}
