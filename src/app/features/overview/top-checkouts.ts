import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowDownRight, lucideArrowUpRight, lucideCircleCheck, lucideInfo, lucideLightbulb, lucideMinus, lucideTriangleAlert } from '@ng-icons/lucide';
import type { CheckoutInsights } from '@core/models';
import { checkoutRows, checkoutSuggestions, methodRows, regionLabel } from '@domain/checkout-insights';
import { formatCents, formatInt, formatPct } from '@domain/money';

/** Qual checkout (página) converte mais, com histórico, comparação com a região e sugestões. */
@Component({
  selector: 'app-top-checkouts',
  imports: [NgIcon],
  providers: [provideIcons({ lucideArrowUpRight, lucideArrowDownRight, lucideMinus, lucideLightbulb, lucideTriangleAlert, lucideCircleCheck, lucideInfo })],
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div>
      <h2 class="text-sm font-medium">Checkouts que mais convertem</h2>
      <p class="text-muted-foreground mt-0.5 text-xs">
        Por página. Conversão = pagos pelo checkout ÷ checkouts iniciados.
        @if (data()?.benchmark; as b) {
          Comparação com {{ b.pages }} checkouts de {{ b.projects }} projeto(s) {{ region() }} nos últimos 30 dias.
        }
      </p>
    </div>
    @if (!data()) {
      <p class="text-muted-foreground py-6 text-center text-sm" role="status">Carregando…</p>
    } @else if (!rows().length) {
      <p class="text-muted-foreground py-6 text-center text-sm">Nenhum checkout com página identificada no período.</p>
    } @else {
      @if (suggestions().length) {
        <ul class="flex flex-col gap-2" aria-label="Sugestões">
          @for (s of suggestions(); track $index) {
            <li class="flex gap-2 rounded-lg border px-3 py-2 text-sm">
              <ng-icon
                [name]="s.tone === 'good' ? 'lucideCircleCheck' : s.tone === 'warning' ? 'lucideTriangleAlert' : 'lucideLightbulb'"
                class="mt-0.5 shrink-0"
                [class]="s.tone === 'good' ? 'text-status-good-text' : s.tone === 'warning' ? 'text-status-serious-text' : 'text-muted-foreground'"
                aria-hidden="true"
              />
              <span><span class="sr-only">{{ s.tone === 'good' ? 'Destaque: ' : s.tone === 'warning' ? 'Atenção: ' : 'Sugestão: ' }}</span>{{ s.text }}</span>
            </li>
          }
        </ul>
      }
      <div class="overflow-x-auto" role="region" tabindex="0" aria-label="Tabela: checkouts por conversão">
        <table class="w-full min-w-[40rem] text-sm">
          <caption class="sr-only">Checkouts por conversão</caption>
          <thead>
            <tr class="text-muted-foreground text-left text-xs">
              <th scope="col" class="py-2 pe-3 font-medium">Checkout</th>
              <th scope="col" class="py-2 pe-3 text-right font-medium">Checkouts</th>
              <th scope="col" class="py-2 pe-3 text-right font-medium">Pagos</th>
              <th scope="col" class="w-48 py-2 pe-3 font-medium">Conversão</th>
              <th scope="col" class="py-2 pe-3 text-right font-medium">vs 30 dias antes</th>
              <th scope="col" class="py-2 pe-3 text-right font-medium">vs projetos {{ region() }}</th>
              <th scope="col" class="py-2 text-right font-medium">Arrecadado</th>
            </tr>
          </thead>
          <tbody class="tabular">
            @for (r of rows(); track r.key) {
              <tr class="border-t" [class.text-muted-foreground]="r.lowSample">
                <th scope="row" class="max-w-64 py-2 pe-3 text-left font-medium">
                  <span class="block break-all">{{ r.path }}</span>
                  <span class="text-muted-foreground block text-xs font-normal break-all">{{ r.domain }}</span>
                  @if (r.lowSample) {
                    <span class="bg-status-warning/15 mt-0.5 inline-block rounded px-1.5 py-px text-[11px] font-normal">poucos dados</span>
                  }
                </th>
                <td class="py-2 pe-3 text-right">{{ int(r.checkouts) }}</td>
                <td class="py-2 pe-3 text-right">{{ int(r.paid) }}</td>
                <td class="py-2 pe-3">
                  <div class="flex items-center gap-2">
                    <div class="bg-muted h-1.5 flex-1 overflow-hidden rounded-full" aria-hidden="true">
                      <div class="h-full rounded-full bg-[var(--chart-1)]" [style.width.%]="((r.conversion ?? 0) / maxConv()) * 100"></div>
                    </div>
                    <span class="w-14 text-right">{{ pct(r.conversion) }}</span>
                  </div>
                </td>
                @for (d of [r.historyDelta, r.regionDelta]; track $index) {
                  <td class="py-2 pe-3 text-right whitespace-nowrap" [class]="tone(d)">
                    @if (d === null) {
                      —
                    } @else {
                      <ng-icon [name]="icon(d)" class="me-0.5 align-[-2px] text-[13px]" aria-hidden="true" />{{ pp(d) }}
                    }
                  </td>
                }
                <td class="py-2 text-right">{{ money(r.valueCents) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      @if (methodBlocks().length) {
        <div class="flex flex-col gap-3">
          <div>
            <h3 class="text-sm font-medium">Meio de pagamento em cada checkout</h3>
            <p class="text-muted-foreground mt-0.5 text-xs">
              Conversão de cada meio escolhido na página. No cartão, Stripe e PayPal só aparecem nos pagos (o checkout não sabe antes qual será usado). Pix direto não
              passa pelo checkout e fica em Composição das doações.
            </p>
          </div>
          <div class="grid gap-3 lg:grid-cols-2">
            @for (b of methodBlocks(); track b.key) {
              <section class="flex flex-col gap-2 rounded-lg border p-3" [attr.aria-label]="'Meios de pagamento em ' + b.path">
                <p class="text-sm font-medium break-all">
                  {{ b.path }} <span class="text-muted-foreground text-xs font-normal">{{ b.domain }}</span>
                </p>
                <ul class="flex flex-col gap-2">
                  @for (m of b.methods; track m.method) {
                    <li class="flex flex-col gap-1 text-sm" [class.text-muted-foreground]="m.lowSample || m.method === 'sem_meio'">
                      <div class="flex flex-wrap items-center gap-x-2">
                        <span class="font-medium">{{ m.label }}</span>
                        @if (m.best) {
                          <span class="bg-status-good/12 text-status-good-text rounded px-1.5 py-px text-[11px] font-medium">mais converte</span>
                        }
                        @if (m.lowSample && m.method !== 'sem_meio') {
                          <span class="bg-status-warning/15 rounded px-1.5 py-px text-[11px]">poucos dados</span>
                        }
                        <span class="text-muted-foreground ms-auto text-xs tabular">{{ int(m.paid) }} de {{ int(m.checkouts) }}</span>
                      </div>
                      <div class="flex items-center gap-2">
                        <div class="bg-muted h-1.5 flex-1 overflow-hidden rounded-full" aria-hidden="true">
                          <div class="h-full rounded-full" [class]="m.best ? 'bg-status-good' : 'bg-[var(--chart-1)]'" [style.width.%]="(m.conversion ?? 0) * 100"></div>
                        </div>
                        <span class="w-14 text-right tabular">{{ pct(m.conversion) }}</span>
                      </div>
                      @if (m.paidBy) {
                        <p class="text-muted-foreground text-xs">Pagos: {{ m.paidBy }}</p>
                      }
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
        </div>
      }
    }
  `,
})
export class TopCheckouts {
  readonly data = input<CheckoutInsights | null | undefined>(null);

  protected readonly rows = computed(() => (this.data() ? checkoutRows(this.data()!) : []));
  protected readonly suggestions = computed(() => (this.data() ? checkoutSuggestions(this.data()!) : []));
  /** Até 4 páginas com volume, com os meios de pagamento de cada uma. */
  protected readonly methodBlocks = computed(() => {
    const d = this.data();
    if (!d) return [];
    return this.rows()
      .filter((r) => !r.lowSample)
      .slice(0, 4)
      .map((r) => ({ key: r.key, path: r.path, domain: r.domain, methods: methodRows(d.pages.find((p) => `${p.domain}|${p.slug}` === r.key)?.methods ?? []) }))
      .filter((b) => b.methods.length);
  });
  protected readonly region = computed(() => regionLabel(this.data()?.region ?? 'BR'));
  protected readonly maxConv = computed(() => Math.max(0.0001, ...this.rows().map((r) => r.conversion ?? 0)));

  protected pct(v: number | null): string {
    return v === null ? '—' : formatPct(v * 100);
  }
  /** "+3,2 p.p." / "−5,0 p.p." */
  protected pp(d: number): string {
    const v = Math.abs(d * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return `${d > 0.0005 ? '+' : d < -0.0005 ? '−' : ''}${v} p.p.`;
  }
  protected icon(d: number): string {
    return Math.abs(d) < 0.005 ? 'lucideMinus' : d > 0 ? 'lucideArrowUpRight' : 'lucideArrowDownRight';
  }
  protected tone(d: number | null): string {
    if (d === null || Math.abs(d) < 0.005) return 'text-muted-foreground';
    return d > 0 ? 'text-status-good-text' : 'text-status-serious-text';
  }
  protected readonly int = formatInt;
  protected money(cents: number): string {
    return formatCents(cents, this.data()?.currency ?? 'BRL');
  }
}
