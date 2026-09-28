import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRefreshCw } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { firstValueFrom } from 'rxjs';
import type { UaMetrics, UaMetricsParams } from '@core/models';
import { MetricsApi } from '@core/api-services/metrics.api';
import { RecordsApi } from '@core/api-services/records.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { formatCents, formatInt, formatPct } from '@domain/money';
import { PERIOD_KEYS, type PeriodKey, periodRange } from '@domain/periods';
import { SELECT_INLINE_CLASS } from '@shared/ui/form';
import { KpiCard } from '@shared/ui/kpi-card';
import { PageHeader } from '@shared/ui/page-header';
import { PeriodPicker, type PeriodValue } from '@shared/ui/period-picker';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { DimensionTable } from './dimension-table';
import { Opportunities } from './opportunities';

const NO_CAMPAIGN = '__sem__';

/** Análise de conversão por navegador, sistema, dispositivo e app de origem. */
@Component({
  selector: 'app-analysis-page',
  imports: [HlmButton, HlmSkeleton, HlmTabsImports, NgIcon, KpiCard, PageHeader, PeriodPicker, EmptyState, ErrorState, DimensionTable, Opportunities],
  providers: [provideIcons({ lucideRefreshCw })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header
      title="Análise de conversão"
      description="Cada lead fica marcado com o navegador e o aparelho em que abriu o checkout; quando doa, é o mesmo lead. As taxas são conversão real, medida no banco."
    >
      <app-period-picker [value]="periodValue()" [exclude]="['today', 'yesterday']" (changed)="setPeriod($event)" />
      @if (campaigns().length || hasNullCampaign() || camp()) {
        <label class="sr-only" for="an-camp">Campanha</label>
        <!-- [selected] em cada opção: o [value] no <select> chega antes das opções do @for e se perde. -->
        <select id="an-camp" [class]="campaignSelect" [attr.title]="camp() || null" (change)="setCampaign($any($event.target).value)">
          <option value="" [selected]="!camp()">Todas as campanhas</option>
          @if (hasNullCampaign() || camp() === noCampaign) {
            <option [value]="noCampaign" [selected]="camp() === noCampaign">(Sem campanha){{ hasNullCampaign() ? '' : ' — sem leads no período' }}</option>
          }
          @for (c of campaignOptions(); track c) {
            <option [value]="c" [selected]="c === camp()">{{ c }}{{ campaigns().includes(c) ? '' : ' — sem leads no período' }}</option>
          }
        </select>
      }
      <button hlmBtn variant="outline" type="button" [disabled]="loading()" (click)="load(true)">
        <ng-icon name="lucideRefreshCw" [class.animate-spin]="loading()" /> Recalcular
      </button>
    </app-page-header>

    @if (error() && metrics()) {
      <app-error-state [compact]="true" [error]="error()" (retry)="load(false)" />
    }

    @if (!metrics()) {
      @if (error()?.code === 'not_found') {
        <!-- 404 = o servidor não tem o endpoint (removido em 6a95b47; volta no fix/restaura-analise-ua). -->
        <div class="rounded-xl border">
          <app-empty-state
            title="Análise indisponível no servidor"
            description="O backend em produção ainda não tem o cálculo de conversão por navegador e dispositivo. Assim que a atualização do servidor subir, esta tela volta a funcionar sem mudar nada aqui."
          />
        </div>
      } @else if (error()) {
        <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load(false)" /></div>
      } @else {
        <div class="flex flex-col gap-4" aria-busy="true">
          <p class="text-muted-foreground text-sm" role="status">Calculando… a primeira consulta do projeto varre a tabela inteira e pode levar alguns segundos.</p>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <hlm-skeleton class="h-24 rounded-xl" />
            }
          </div>
          <hlm-skeleton class="h-72 rounded-xl" />
        </div>
      }
    } @else if (metrics(); as m) {
      <p class="text-muted-foreground -mt-2 text-xs" role="status">
        {{ m.cached ? 'Resultado em cache (até 5 min). Use Recalcular para refazer a conta.' : 'Calculado em ' + seconds(m.elapsedMs) + '.' }}
      </p>

      @if (!m.overall.records) {
        <div class="rounded-xl border">
          <app-empty-state title="Nenhum lead no período" description="Escolha um período maior ou outra campanha." />
        </div>
      } @else {
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5" [class.opacity-60]="loading()">
          <app-kpi-card label="Leads" [value]="int(m.overall.records)" hint="Pessoas que abriram o checkout no período." />
          <app-kpi-card label="Doações" [value]="int(m.overall.paid)" [sub]="pct(m.overall.conversion) + ' dos leads'" />
          <app-kpi-card label="Conversão real" [value]="pct(m.overall.baseConversion)" sub="sem bots e sem Pix direto" hint="Doações ÷ leads do tráfego identificável." />
          <app-kpi-card label="Receita" [value]="money(m.overall.valueCents, m.currency)" [sub]="'Ticket médio ' + money(m.overall.ticketCents, m.currency)" />
          <app-kpi-card label="Tráfego identificável" [value]="pct(m.overall.coverage)" [sub]="int(m.overall.noUaRecords) + ' entradas sem origem'" />
        </div>

        @if (m.overall.noUaRecords > 0) {
          <p class="bg-muted/40 rounded-lg border px-4 py-3 text-sm">
            <strong>{{ int(m.overall.noUaPaid) }}</strong> doações vieram de <strong>Pix direto</strong> (pagaram sem passar pela página —
            {{ int(m.overall.noUaRecords) }} entradas sem origem). Contam na receita, mas ficam <strong>fora</strong> da conversão: não são resultado do funil.
          </p>
        }

        @if (m.segments.length) {
          <section class="bg-card ring-foreground/10 rounded-xl p-5 ring-1" [class.opacity-60]="loading()">
            <app-opportunities [segments]="m.segments" [coverage]="m.segmentCoverage" [currency]="m.currency" />
          </section>
        }

        <section class="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1" aria-labelledby="dim-title" [class.opacity-60]="loading()">
          <h2 id="dim-title" class="text-base font-semibold">Por tipo de tráfego</h2>
          <hlm-tabs [tab]="tab()" (tabActivated)="tab.set($event)" class="flex flex-col gap-4">
            <hlm-tabs-list aria-label="Dimensão" class="max-w-full overflow-x-auto">
              @for (d of m.dimensions; track d.key) {
                <button type="button" [hlmTabsTrigger]="d.key">{{ d.label }}</button>
              }
            </hlm-tabs-list>
            @for (d of m.dimensions; track d.key) {
              <div [hlmTabsContent]="d.key">
                <app-dimension-table [dimension]="d" [base]="m.overall.baseConversion" [currency]="m.currency" />
              </div>
            }
          </hlm-tabs>
        </section>
      }
    }
  `,
})
export class AnalysisPage {
  /** Query params (withComponentInputBinding). */
  readonly p = input<string>();
  readonly de = input<string>();
  readonly ate = input<string>();
  readonly camp = input<string>();

  private readonly api = inject(MetricsApi);
  private readonly records = inject(RecordsApi);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  protected readonly ctx = inject(ProjectContext);

  /** Nomes de campanha diferem no fim ("… | frio", "… | quente"): o select pode crescer. */
  protected readonly campaignSelect = SELECT_INLINE_CLASS.replace('max-w-64', 'max-w-full sm:max-w-md');
  protected readonly noCampaign = NO_CAMPAIGN;
  protected readonly metrics = signal<UaMetrics | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly campaigns = signal<string[]>([]);
  protected readonly hasNullCampaign = signal(false);
  /** A campanha do filtro sempre aparece, mesmo sem leads no período: senão o select mostra "Todas" com o filtro ativo. */
  protected readonly campaignOptions = computed(() => {
    const c = this.camp();
    const list = this.campaigns();
    return c && c !== NO_CAMPAIGN && !list.includes(c) ? [c, ...list] : list;
  });
  protected readonly tab = linkedSignal(() => this.metrics()?.dimensions[0]?.key ?? 'browser');

  /** Padrão: últimos 30 dias (a amostra de um dia é pequena demais). */
  private readonly period = computed<PeriodKey>(() => {
    const p = this.p() as PeriodKey | undefined;
    return p && PERIOD_KEYS.includes(p) && p !== 'today' && p !== 'yesterday' ? p : 'last30';
  });
  protected readonly periodValue = computed<PeriodValue>(() => ({ period: this.period(), from: this.de() ?? null, to: this.ate() ?? null, dayTz: 'sp' }));
  private readonly params = computed<UaMetricsParams>(() => {
    const range = periodRange(this.period(), Date.now(), { from: this.de() ?? null, to: this.ate() ?? null });
    const camp = this.camp();
    return {
      dataFrom: range?.from ?? null,
      dataTo: range?.to ?? null,
      campaignIn: camp && camp !== NO_CAMPAIGN ? [camp] : null,
      campaignIncludeNull: camp === NO_CAMPAIGN,
    };
  });
  private seq = 0;

  constructor() {
    effect(() => {
      const slug = this.ctx.slug();
      const params = this.params();
      if (slug) untracked(() => void this.fetch(slug, params, false));
    });
    // Campanhas do período, para o filtro (precisa de acesso às doações; sem ele, o filtro some).
    effect(() => {
      const slug = this.ctx.slug();
      const { dataFrom, dataTo } = this.params();
      if (!slug || !this.session.can('registros.view')) return;
      untracked(() =>
        firstValueFrom(this.records.facets(slug, { page: 1, pageSize: 1, dataFrom, dataTo }))
          .then((f) => {
            this.campaigns.set(f.campaigns ?? []);
            this.hasNullCampaign.set(!!f.campaignHasNull);
          })
          .catch(() => this.campaigns.set([])),
      );
    });
  }

  protected load(refresh: boolean): void {
    const slug = this.ctx.slug();
    if (slug) void this.fetch(slug, this.params(), refresh);
  }

  private async fetch(slug: string, params: UaMetricsParams, refresh: boolean): Promise<void> {
    const id = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const m = await firstValueFrom(this.api.userAgent(slug, { ...params, refresh }));
      if (id === this.seq) this.metrics.set(m);
    } catch (err) {
      if (id === this.seq) this.error.set(toApiError(err));
    } finally {
      if (id === this.seq) this.loading.set(false);
    }
  }

  protected setPeriod(v: PeriodValue): void {
    void this.router.navigate([], {
      queryParams: { p: v.period === 'last30' ? null : v.period, de: v.period === 'custom' ? v.from : null, ate: v.period === 'custom' ? v.to : null },
      queryParamsHandling: 'merge',
    });
  }

  protected setCampaign(value: string): void {
    void this.router.navigate([], { queryParams: { camp: value || null }, queryParamsHandling: 'merge' });
  }

  protected seconds(ms: number): string {
    return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} s`;
  }
  protected readonly int = formatInt;
  protected pct(v: number): string {
    return formatPct(v * 100);
  }
  protected money(cents: number, currency: string): string {
    return formatCents(cents, currency);
  }
}
