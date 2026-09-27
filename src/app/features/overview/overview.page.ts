import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import type { IshLunaRecord, ManualField, ManualRecord } from '@core/models';
import { ModulesApi } from '@core/api-services/modules.api';
import { RecordsApi } from '@core/api-services/records.api';
import { SessionService } from '@core/auth/session.service';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ProjectContext } from '@core/project/project-context';
import { liveQuery } from '@core/realtime/live-query';
import { map } from 'rxjs';
import { LiveService } from '@core/realtime/live.service';
import { injectRecordsUrlState } from '@core/state/records-url-state';
import { todaySp } from '@domain/dates';
import { averageTicket, checkoutConversion, checkoutsStarted, deltaPct, deltaPp } from '@domain/kpis';
import { brlEquivalent, formatInt, formatMoney, formatPct } from '@domain/money';
import { bucketFor, effectiveWindow, periodRange, previousWindow } from '@domain/periods';
import { URL_KEYS, periodSummary, utmifyOffsetFor } from '@domain/records-filters';
import { KpiCard } from '@shared/ui/kpi-card';
import { PageHeader } from '@shared/ui/page-header';
import { SentinelBeacon } from '@shared/ui/sentinel-beacon';
import { PeriodPicker, type PeriodValue } from '@shared/ui/period-picker';
import { ErrorState } from '@shared/ui/states';
import { CompositionCard } from './composition-card';
import { DropoffCard } from './dropoff-card';
import { RecentActivity } from './recent-activity';
import { TopCampaigns } from './top-campaigns';
import { TopCheckouts } from './top-checkouts';
import { TrendChart } from './trend-chart';

const CARD = 'bg-card text-card-foreground ring-foreground/10 rounded-xl p-4 ring-1 sm:p-5';

/**
 * Visão geral do projeto: o que aconteceu no período, em uma tela.
 * Antes os indicadores ficavam abaixo de 13 filtros, dentro do card da tabela.
 */
@Component({
  selector: 'app-overview-page',
  imports: [
    PageHeader,
    SentinelBeacon,
    PeriodPicker,
    KpiCard,
    ErrorState,
    TrendChart,
    CompositionCard,
    DropoffCard,
    TopCampaigns,
    TopCheckouts,
    RecentActivity,
    HlmButton,
    NgIcon,
    RouterLink,
  ],
  providers: [provideIcons({ lucideArrowRight })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header title="Visão geral" [description]="subtitle()">
      @if (ctx.slug(); as slug) {
        <app-sentinel-beacon [slug]="slug" />
      }
      <app-period-picker [value]="periodValue()" [projectOffset]="ctx.utmifyOffset()" (changed)="setPeriod($event)" />
      <a hlmBtn variant="outline" [routerLink]="['..', 'doacoes']" [queryParams]="periodParams()">
        Ver doações <ng-icon name="lucideArrowRight" />
      </a>
    </app-page-header>

    @if (summary.error() && summary.data()) {
      <app-error-state [error]="summary.error()" [compact]="true" (retry)="summary.refresh()" />
    }

    @if (summary.error() && !summary.data()) {
      <div [class]="card">
        <app-error-state [error]="summary.error()" (retry)="summary.refresh()" />
      </div>
    } @else {
      <section aria-label="Indicadores" class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <app-kpi-card
          label="Checkouts iniciados"
          [loading]="!s()"
          [value]="int(checkouts())"
          [sub]="s() ? int(s()!.icCount) + ' pendentes · ' + money(s()!.icValue) + ' em aberto' : null"
          [delta]="deltaPct(checkouts(), prevCheckouts())"
          [deltaLabel]="compareLabel()"
          hint="Pessoas que geraram o Pix no checkout: pendentes + pagas pelo checkout."
        />
        <app-kpi-card
          label="Doações pagas"
          [loading]="!s()"
          [value]="int(s()?.paidCount)"
          [sub]="s() ? int(s()!.paidFunnelCount) + ' pelo checkout · ' + int(s()!.paidCount - s()!.paidFunnelCount) + ' Pix direto e recorrência' : null"
          [delta]="deltaPct(s()?.paidCount ?? null, prev()?.paidCount ?? null)"
          [deltaLabel]="compareLabel()"
          hint="Todas as origens: checkout, Pix direto na chave e parcelas recorrentes."
        />
        <app-kpi-card
          label="Arrecadado"
          [loading]="!s()"
          [value]="money(s()?.paidValue)"
          [sub]="raisedSub()"
          [delta]="deltaPct(s()?.paidValue ?? null, prev()?.paidValue ?? null)"
          [deltaLabel]="compareLabel()"
          hint="Soma das doações pagas no período, na moeda do projeto."
        />
        <app-kpi-card
          label="Conversão do checkout"
          [loading]="!s()"
          [value]="pct(conversion())"
          sub="pagos pelo checkout ÷ checkouts iniciados"
          [delta]="deltaPp(conversion(), prevConversion())"
          deltaUnit="pp"
          [deltaLabel]="compareLabel()"
          hint="Não inclui Pix direto, parcelas recorrentes nem renovações — esses não passam pelo checkout."
        />
        <app-kpi-card
          label="Ticket médio"
          [loading]="!s()"
          [value]="money(ticket())"
          sub="por doação, sem a taxa de R$ 4,99"
          [delta]="deltaPct(ticket(), prevTicket())"
          [deltaLabel]="compareLabel()"
        />
      </section>

      <div class="grid gap-5 lg:grid-cols-3">
        <section [class]="card + ' flex flex-col lg:col-span-2'" aria-label="Tendência">
          @if (statsEnabled) {
            <app-trend-chart [stats]="stats.data()" [currency]="currency()" />
          } @else {
            <p class="text-muted-foreground text-sm">O gráfico de tendência precisa do endpoint /records/stats (docs/backend/04).</p>
          }
        </section>
        <section [class]="card" aria-label="Últimas doações">
          <app-recent-activity [records]="feed.data()?.records" (openRecord)="openRecord($event)" />
        </section>
      </div>

      <div class="grid gap-5 lg:grid-cols-2">
        <section [class]="card" aria-label="Composição das doações">
          <app-composition-card [data]="summary.data()?.paidBreakdown" [currency]="currency()" />
        </section>
        <section [class]="card" aria-label="Onde o Pix parou">
          <app-dropoff-card [data]="summary.data()?.funnelDropoff" />
        </section>
      </div>

      @if (statsEnabled) {
        <section [class]="card" aria-label="Campanhas">
          <app-top-campaigns [groups]="stats.data()?.groups" [currency]="currency()" (open)="openCampaign($event)" />
        </section>
      }
      @if (checkoutsEnabled) {
        <section [class]="card" aria-label="Checkouts que mais convertem">
          <app-top-checkouts [data]="checkoutInsights.data()" />
        </section>
      }
    }
  `,
})
export class OverviewPage {
  protected readonly ctx = inject(ProjectContext);
  private readonly api = inject(RecordsApi);
  private readonly modulesApi = inject(ModulesApi);
  private readonly session = inject(SessionService);
  private readonly live = inject(LiveService);
  private readonly router = inject(Router);
  private readonly url = injectRecordsUrlState();
  protected readonly statsEnabled = inject(RUNTIME_CONFIG).features.stats;
  protected readonly checkoutsEnabled = inject(RUNTIME_CONFIG).features.checkoutInsights;
  protected readonly card = CARD;

  protected readonly currency = this.ctx.currency;
  private readonly filters = this.url.filters;
  /** Só muda quando vira o dia (evita refazer consultas a cada segundo). */
  private readonly today = computed(() => todaySp(this.live.now()));

  protected readonly periodValue = computed<PeriodValue>(() => {
    const f = this.filters();
    return { period: f.period, from: f.from, to: f.to, dayTz: f.dayTz };
  });

  private readonly range = computed(() => {
    this.today();
    const f = this.filters();
    return periodRange(f.period, Date.now(), { from: f.from, to: f.to });
  });

  private readonly window = computed(() => effectiveWindow(this.range(), utmifyOffsetFor(this.filters(), this.ctx.utmifyOffset())));

  private readonly base = computed(() => {
    const slug = this.ctx.slug();
    if (!slug) return null;
    const w = this.window();
    return { slug, dataFrom: w?.from ?? null, dataTo: w?.to ?? null };
  });

  protected readonly summary = liveQuery({
    params: this.base,
    fetch: (p) =>
      this.api.query(p.slug, { page: 1, pageSize: 1, includeFunnel: true, includeFacets: false, dataFrom: p.dataFrom, dataTo: p.dataTo }),
  });

  private readonly recordSort = inject(RUNTIME_CONFIG).features.recordSort;

  /** Últimos pagos. Sem orderBy no backend (doc 06), pede mais e ordena por paidAt aqui. */
  protected readonly feed = liveQuery({
    params: this.base,
    fetch: (p) =>
      this.api
        .query(p.slug, {
          page: 1,
          pageSize: this.recordSort ? 8 : 40,
          event: 'paid',
          ...(this.recordSort ? { orderBy: 'paidAt' as const, orderDir: 'desc' as const } : {}),
          includeFacets: false,
          dataFrom: p.dataFrom,
          dataTo: p.dataTo,
        })
        .pipe(
          map((r) =>
            this.recordSort ? r : { ...r, records: [...r.records].sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? '')).slice(0, 8) },
          ),
        ),
  });

  private readonly comparison = computed(() => {
    const b = this.base();
    const w = this.window();
    if (!b || !w) return null;
    const prev = previousWindow(w, this.filters().period, Date.now());
    return prev ? { slug: b.slug, ...prev } : null;
  });

  protected readonly previous = liveQuery({
    params: this.comparison,
    intervalMs: 5 * 60_000,
    fetch: (p) =>
      this.api.query(p.slug, { page: 1, pageSize: 1, includeFacets: false, dataFrom: p.window.from, dataTo: p.window.to }),
  });

  protected readonly stats = liveQuery({
    params: computed(() => {
      const b = this.base();
      return b && this.statsEnabled ? { ...b, bucket: bucketFor(this.range()) } : null;
    }),
    intervalMs: 30_000,
    fetch: (p) => this.api.stats(p.slug, { dataFrom: p.dataFrom, dataTo: p.dataTo, bucket: p.bucket, groupBy: 'campaign' }),
  });

  /** "Checkouts que mais convertem": muda devagar (histórico e região), relê a cada 5 min. */
  protected readonly checkoutInsights = liveQuery({
    params: computed(() => (this.checkoutsEnabled ? this.base() : null)),
    intervalMs: 5 * 60_000,
    fetch: (p) => this.api.checkouts(p.slug, { dataFrom: p.dataFrom, dataTo: p.dataTo }),
  });

  /** Total dos registros manuais no período (módulo). */
  protected readonly manual = liveQuery({
    params: computed(() => {
      const slug = this.ctx.slug();
      return slug && this.ctx.modules().manualRecords && this.session.can('manual.view') ? { slug } : null;
    }),
    intervalMs: 60_000,
    fetch: (p) => this.modulesApi.manual(p.slug),
  });

  protected readonly s = computed(() => this.summary.data()?.summary);
  protected readonly prev = computed(() => this.previous.data()?.summary);
  protected readonly compareLabel = computed(() => this.comparison()?.label ?? '');

  protected readonly checkouts = computed(() => (this.s() ? checkoutsStarted(this.s()!) : null));
  protected readonly prevCheckouts = computed(() => (this.prev() ? checkoutsStarted(this.prev()!) : null));
  protected readonly conversion = computed(() => (this.s() ? checkoutConversion(this.s()!) : null));
  protected readonly prevConversion = computed(() => (this.prev() ? checkoutConversion(this.prev()!) : null));
  protected readonly ticket = computed(() => (this.s() ? averageTicket(this.s()!, this.summary.data()?.paidBreakdown) : null));
  protected readonly prevTicket = computed(() => (this.prev() ? averageTicket(this.prev()!, this.previous.data()?.paidBreakdown) : null));

  private readonly manualTotal = computed(() => {
    const data = this.manual.data();
    if (!data) return null;
    return sumManual(data.fields, data.records, this.range());
  });

  protected readonly raisedSub = computed(() => {
    const s = this.s();
    if (!s) return null;
    const brl = brlEquivalent(s.paidValue, s.currency, s.brlRate);
    if (brl) return brl;
    const manual = this.manualTotal();
    return manual != null ? `com registros manuais: ${formatMoney(s.paidValue + manual, 'BRL')}` : null;
  });

  protected readonly subtitle = computed(() => `${this.ctx.project()?.name ?? ''} · ${periodSummary(this.filters())}`);
  protected readonly periodParams = computed(() => {
    const f = this.filters();
    return {
      [URL_KEYS.period]: f.period === 'today' ? null : f.period,
      [URL_KEYS.from]: f.from,
      [URL_KEYS.to]: f.to,
      [URL_KEYS.dayTz]: f.dayTz === 'auto' ? null : f.dayTz,
    };
  });

  protected setPeriod(v: PeriodValue): void {
    this.url.update({ period: v.period, from: v.from, to: v.to, dayTz: v.dayTz });
  }

  protected openRecord(r: IshLunaRecord): void {
    void this.router.navigate(['/p', this.ctx.slug(), 'doacoes'], {
      queryParams: { ...this.periodParams(), [URL_KEYS.view]: 'pagos', lead: r.leadId },
    });
  }

  protected openCampaign(label: string): void {
    void this.router.navigate(['/p', this.ctx.slug(), 'doacoes'], {
      queryParams: { ...this.periodParams(), [URL_KEYS.campaigns]: label },
    });
  }

  protected int = (v: number | null | undefined) => formatInt(v);
  protected pct = (v: number | null | undefined) => formatPct(v);
  protected money = (v: number | null | undefined) => formatMoney(v ?? null, this.s()?.currency ?? this.currency());
  protected deltaPct = deltaPct;
  protected deltaPp = deltaPp;
}

/** Soma dos campos numéricos dos registros manuais com data no período (porta do records-table.tsx). */
function sumManual(fields: ManualField[], records: ManualRecord[], range: { from: string; to: string } | null): number {
  const numeric = fields.filter((f) => f.type === 'number').map((f) => f.key);
  let total = 0;
  for (const r of records) {
    const day = r.createdAt.slice(0, 10);
    if (range && (day < range.from || day > range.to)) continue;
    for (const key of numeric) {
      const v = Number(r.data[key]);
      if (Number.isFinite(v)) total += v;
    }
  }
  return total;
}
