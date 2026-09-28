import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload, lucideExternalLink, lucideMousePointerClick, lucideRefreshCw } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { ClarityPageSort, ClarityPages, ClaritySummary } from '@core/models';
import { ClarityApi } from '@core/api-services/clarity.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { clarityDashboardUrl, clarityDigest, clarityHeatmapsUrl, clarityRecordingsUrl, dimensionLabel, formatSeconds } from '@domain/clarity';
import { downloadJson } from '@domain/csv';
import { formatWall } from '@domain/dates';
import { deltaPct, deltaPp } from '@domain/kpis';
import { formatInt, formatPct } from '@domain/money';
import { SELECT_INLINE_CLASS } from '@shared/ui/form';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { KpiCard } from '@shared/ui/kpi-card';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { ClarityTable } from './clarity-table';

type Summary = Extract<ClaritySummary, { configured: true }>;
type Pages = Extract<ClarityPages, { configured: true }>;

const SORTS: { value: ClarityPageSort; label: string }[] = [
  { value: 'rage', label: 'Mais cliques de raiva' },
  { value: 'dead', label: 'Mais cliques mortos' },
  { value: 'quickback', label: 'Mais voltas rápidas' },
  { value: 'errors', label: 'Mais erros' },
  { value: 'sessions', label: 'Mais sessões' },
];
/** Abaixo disso a taxa da página oscila demais para comparar. */
const MIN_SESSIONS = 20;
/** Páginas pedidas ao backend por ordenação. */
const PAGE_LIMIT = 50;
/** Cada coleta faz 3 chamadas à API do Clarity (URL, dispositivo, origem). */
const CALLS_PER_SYNC = 3;

/** Comportamento na página (Microsoft Clarity): atrito por página, dispositivo e origem. */
@Component({
  selector: 'app-behavior-page',
  imports: [HlmButton, HlmSkeleton, NgIcon, RouterLink, KpiCard, PageHeader, EmptyState, ErrorState, ClarityTable],
  providers: [provideIcons({ lucideRefreshCw, lucideExternalLink, lucideDownload, lucideMousePointerClick })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header
      title="Comportamento na página"
      description="O que os visitantes fazem no site de doação, medido pelo Microsoft Clarity: onde clicam com raiva, onde clicam e nada acontece, quanto rolam e quanto tempo ficam."
    >
      @if (data(); as d) {
        @if (d.availableDates.length) {
          <label class="sr-only" for="bh-day">Dia da coleta</label>
          <!-- [selected] em cada opção: o [value] no <select> chega antes das opções do @for e se perde. -->
          <select id="bh-day" [class]="selectInline" (change)="setDay($any($event.target).value)">
            @for (day of d.availableDates; track day; let first = $first) {
              <option [value]="day" [selected]="day === d.snapshotDate">{{ dayLabel(day) }}{{ first ? ' · mais recente' : '' }}</option>
            }
          </select>
        }
        @if (canSync()) {
          <!-- aria-disabled (e não disabled): o botão não perde o foco durante a coleta nem quando a cota acaba. -->
          <button
            hlmBtn
            variant="outline"
            type="button"
            class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            [attr.aria-disabled]="syncBlocked() ? 'true' : null"
            [attr.aria-describedby]="syncBlocked() ? 'bh-quota' : null"
            (click)="sync()"
          >
            <ng-icon name="lucideRefreshCw" [class.animate-spin]="syncing()" /> {{ syncing() ? 'Coletando…' : 'Coletar agora' }}
          </button>
        }
        <a hlmBtn variant="outline" [href]="dashboardUrl(d.config.projectId)" target="_blank" rel="noopener">
          <ng-icon name="lucideExternalLink" /> Abrir no Clarity<span class="sr-only"> (nova aba)</span>
        </a>
      }
    </app-page-header>

    @if (error() && summary()) {
      <app-error-state [compact]="true" [error]="error()" (retry)="reload()" />
    }

    @if (!summary()) {
      @if (error()) {
        <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="reload()" /></div>
      } @else {
        <div class="flex flex-col gap-4" aria-busy="true" aria-label="Carregando dados do Clarity">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            @for (i of [1, 2, 3, 4]; track i) {
              <hlm-skeleton class="h-24 rounded-xl" />
            }
          </div>
          <hlm-skeleton class="h-72 rounded-xl" />
        </div>
      }
    } @else if (!data()) {
      <div class="rounded-xl border">
        <app-empty-state
          icon="lucideMousePointerClick"
          title="Clarity não configurado neste projeto"
          description="Cadastre o ID do projeto e o token de exportação do Microsoft Clarity para ver aqui o comportamento dos visitantes."
        >
          @if (canConfigure()) {
            <a hlmBtn routerLink="../../configuracoes/clarity">Configurar o Clarity</a>
          } @else {
            <p class="text-muted-foreground text-sm">Peça a quem administra o projeto para cadastrar o Clarity.</p>
          }
        </app-empty-state>
      </div>
    } @else if (data(); as d) {
      <p id="bh-quota" class="text-muted-foreground -mt-2 text-xs" role="status">
        @if (d.snapshotDate) {
          Coleta de {{ dayLabel(d.snapshotDate) }}: últimas 24 horas até o momento da coleta.
        }
        Cota da API do Clarity hoje: {{ d.config.callsToday }} de {{ d.config.dailyCallBudget }} chamadas (cada coleta usa {{ callsPerSync }}; renova às 21h de
        Brasília).
        @if (!d.config.isActive) {
          <strong class="text-foreground">Integração desativada: sem coletas novas.</strong>
        } @else if (quotaLeft() < callsPerSync) {
          <strong class="text-foreground">Cota insuficiente para uma coleta completa hoje (restam {{ quotaLeft() > 0 ? quotaLeft() : 0 }}).</strong>
        }
      </p>

      @if (!d.snapshotDate || !d.hasData) {
        <div class="rounded-xl border">
          <app-empty-state icon="lucideMousePointerClick" [title]="d.snapshotDate ? 'A coleta veio vazia' : 'Ainda não há coletas'" [description]="emptyText()" />
        </div>
      } @else {
        @if (d.truncated.length) {
          <p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" role="note">
            O Clarity devolve no máximo 1.000 linhas por consulta e cortou esta coleta ({{ truncatedLabel() }}). Os totais podem estar um pouco abaixo do real.
          </p>
        }

        @if (kpis().length) {
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" [class.opacity-60]="loading()">
            @for (k of kpis(); track k.label) {
              <app-kpi-card
                [label]="k.label"
                [value]="k.value"
                [sub]="k.sub"
                [hint]="k.hint"
                [delta]="k.delta"
                [deltaUnit]="k.unit"
                [invert]="k.invert"
                [deltaLabel]="deltaLabel()"
              />
            }
          </div>
        } @else {
          <p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" role="note">
            Os indicadores gerais vêm do recorte por dispositivo, que não foi coletado neste dia (a coleta saiu parcial).
          </p>
        }

        <section class="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1" aria-labelledby="bh-pages" [class.opacity-60]="pagesLoading()">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="bh-pages" class="text-base font-semibold">Páginas com mais atrito</h2>
              <p class="text-muted-foreground mt-1 text-sm">
                Só páginas com {{ minSessions }} sessões ou mais. O mapa de calor abre no Clarity (a API dele não entrega a imagem).
              </p>
            </div>
            <div class="flex items-center gap-2">
              <label class="text-muted-foreground text-sm whitespace-nowrap" for="bh-sort">Ordenar por</label>
              <select id="bh-sort" [class]="selectInline" (change)="setSort($any($event.target).value)">
                @for (s of sorts; track s.value) {
                  <option [value]="s.value" [selected]="s.value === sort()">{{ s.label }}</option>
                }
              </select>
            </div>
          </div>
          @if (pages(); as p) {
            @if (p.pages.length) {
              <app-clarity-table kind="page" caption="Atrito por página" [rows]="p.pages" [projectId]="d.config.projectId" />
              @if (p.pages.length >= pageLimit) {
                <p class="text-muted-foreground text-xs">Mostrando as {{ pageLimit }} primeiras pela ordenação escolhida ({{ p.totalUrls }} páginas nesta coleta).</p>
              } @else if (p.totalUrls > p.pages.length) {
                <p class="text-muted-foreground text-xs">{{ p.pages.length }} de {{ p.totalUrls }} páginas (as demais têm menos de {{ minSessions }} sessões).</p>
              }
            } @else if (p.totalUrls) {
              <app-empty-state title="Nenhuma página com sessões suficientes" [description]="'Nenhuma página teve ' + minSessions + ' sessões ou mais nesta coleta.'" />
            } @else {
              <app-empty-state title="Páginas não coletadas" description="O recorte por página não veio nesta coleta (a coleta saiu parcial)." />
            }
          } @else if (pagesError()) {
            <app-error-state [compact]="true" [error]="pagesError()" (retry)="reloadPages()" />
          } @else {
            <hlm-skeleton class="h-48 rounded-lg" />
          }
        </section>

        <section class="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1" aria-labelledby="bh-devices">
          <h2 id="bh-devices" class="text-base font-semibold">Por dispositivo</h2>
          @if (d.devices.length) {
            <app-clarity-table kind="device" caption="Comportamento por dispositivo" [rows]="d.devices" [total]="d.kpis?.sessions ?? null" />
          } @else {
            <p class="text-muted-foreground text-sm">Este recorte não foi coletado neste dia.</p>
          }
        </section>
        <section class="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1" aria-labelledby="bh-sources">
          <h2 id="bh-sources" class="text-base font-semibold">Por origem do tráfego</h2>
          @if (topSources().length) {
            <p class="text-muted-foreground -mt-2 text-sm">As 10 origens com mais sessões (origem / mídia e, embaixo, a campanha).</p>
            <app-clarity-table kind="source" caption="Comportamento por origem, mídia e campanha" [rows]="topSources()" [total]="d.kpis?.sessions ?? null" />
          } @else {
            <p class="text-muted-foreground text-sm">Este recorte não foi coletado neste dia.</p>
          }
        </section>

        <section class="bg-muted/40 flex flex-col gap-3 rounded-xl border p-5 text-sm" aria-labelledby="bh-more">
          <h2 id="bh-more" class="text-base font-semibold">Mapas de calor, gravações e IA</h2>
          <p>
            A API do Clarity entrega só números: <strong>mapas de calor e gravações ficam no site do Clarity</strong>. Use "Mapa de calor" em uma página da tabela (o
            endereço é copiado para você colar no filtro) ou abra direto:
          </p>
          <div class="flex flex-wrap gap-2">
            <a hlmBtn variant="outline" size="sm" [href]="heatmapsUrl(d.config.projectId)" target="_blank" rel="noopener">
              Mapas de calor<span class="sr-only"> (abre o Clarity em nova aba)</span>
            </a>
            <a hlmBtn variant="outline" size="sm" [href]="recordingsUrl(d.config.projectId)" target="_blank" rel="noopener">
              Gravações<span class="sr-only"> (abre o Clarity em nova aba)</span>
            </a>
            <button hlmBtn variant="outline" size="sm" type="button" class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50" [attr.aria-disabled]="exporting() ? 'true' : null" (click)="exportForAi(d)">
              <ng-icon name="lucideDownload" /> Baixar dados para IA (JSON)
            </button>
          </div>
          <p class="text-muted-foreground text-xs leading-relaxed">
            As coletas ficam guardadas por dia no servidor. O JSON traz esta coleta e a anterior, sem nenhum dado pessoal, pronto para colar numa conversa com a IA e
            comparar. Para a IA "ver" um mapa de calor, baixe o PNG ou o CSV no Clarity e anexe junto.
          </p>
        </section>
      }
    }
  `,
})
export class BehaviorPage {
  /** Query params (withComponentInputBinding). */
  readonly dia = input<string>();
  readonly ordem = input<string>();

  private readonly api = inject(ClarityApi);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly ctx = inject(ProjectContext);

  protected readonly selectInline = SELECT_INLINE_CLASS;
  protected readonly sorts = SORTS;
  protected readonly minSessions = MIN_SESSIONS;
  protected readonly pageLimit = PAGE_LIMIT;
  protected readonly callsPerSync = CALLS_PER_SYNC;

  protected readonly summary = signal<ClaritySummary | null>(null);
  protected readonly previous = signal<Summary | null>(null);
  protected readonly pages = signal<Pages | null>(null);
  protected readonly loading = signal(false);
  protected readonly pagesLoading = signal(false);
  protected readonly syncing = signal(false);
  protected readonly exporting = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly pagesError = signal<ApiError | null>(null);

  protected readonly canSync = computed(() => this.session.can('clarity.sync'));
  /** A seção fica em Configurações, que exige abrigos.view. */
  protected readonly canConfigure = computed(() => this.session.can('clarity.edit') && this.session.can('abrigos.view'));
  protected readonly sort = computed<ClarityPageSort>(() => SORTS.find((s) => s.value === this.ordem())?.value ?? 'rage');
  private readonly day = computed(() => (/^\d{4}-\d{2}-\d{2}$/.test(this.dia() ?? '') ? this.dia()! : null));

  protected readonly data = computed(() => {
    const s = this.summary();
    return s?.configured ? s : null;
  });
  protected readonly quotaLeft = computed(() => {
    const c = this.data()?.config;
    return c ? c.dailyCallBudget - c.callsToday : 0;
  });
  /** Sem cota para as 3 chamadas a coleta sai parcial: melhor não oferecer. */
  protected readonly syncBlocked = computed(() => this.syncing() || !this.data()?.config.isActive || this.quotaLeft() < CALLS_PER_SYNC);
  protected readonly topSources = computed(() => this.data()?.sources.slice(0, 10) ?? []);
  protected readonly truncatedLabel = computed(() => (this.data()?.truncated ?? []).map(dimensionLabel).join(', '));
  protected readonly emptyText = computed(() => {
    const d = this.data();
    if (d?.snapshotDate) return 'O Clarity não registrou sessões na janela desta coleta. Confira se o script do Clarity está instalado no site.';
    const how =
      this.canSync() && d?.config.isActive ? 'Use "Coletar agora" para trazer as últimas 24 horas.' : 'Peça a quem administra o projeto para fazer a primeira coleta.';
    return `${how} A coleta automática diária só roda se estiver ligada no servidor.`;
  });
  private readonly previousDate = computed(() => {
    const d = this.data();
    if (!d?.snapshotDate) return null;
    const i = d.availableDates.indexOf(d.snapshotDate);
    return i >= 0 ? (d.availableDates[i + 1] ?? null) : null;
  });
  protected readonly deltaLabel = computed(() => {
    const p = this.previous()?.snapshotDate;
    return p ? `vs ${this.dayLabel(p)}` : '';
  });

  protected readonly kpis = computed(() => {
    const k = this.data()?.kpis;
    if (!k) return [];
    const prev = this.previous()?.kpis ?? null;
    const rate = (label: string, key: 'rage' | 'dead' | 'quickback' | 'excessiveScroll', hint: string) => ({
      label,
      value: formatPct(k[key].sessionsPct),
      sub: 'das sessões',
      hint,
      delta: deltaPp(k[key].sessionsPct, prev?.[key].sessionsPct ?? null),
      unit: 'pp' as const,
      invert: true,
    });
    return [
      {
        label: 'Sessões',
        value: formatInt(k.sessions),
        sub: `${formatInt(k.users)} visitantes · ${formatInt(k.botSessions)} de robôs`,
        hint: 'Visitas ao site nas 24 horas da coleta, segundo o Clarity.',
        delta: deltaPct(k.sessions, prev?.sessions ?? null),
        unit: 'pct' as const,
        invert: false,
      },
      {
        label: 'Tempo ativo médio',
        value: formatSeconds(k.engagementTime),
        sub: k.pagesPerSession === null ? null : `${k.pagesPerSession.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} páginas por sessão`,
        hint: 'Tempo em que a pessoa interagiu de fato com a página (sem contar aba parada).',
        delta: null,
        unit: 'pct' as const,
        invert: false,
      },
      {
        label: 'Rolagem média',
        value: formatPct(k.scrollDepth, 0),
        sub: 'da altura da página',
        hint: 'Até onde, em média, as pessoas rolam a página.',
        delta: deltaPp(k.scrollDepth, prev?.scrollDepth ?? null),
        unit: 'pp' as const,
        invert: false,
      },
      {
        label: 'Erros de JavaScript',
        value: formatPct(k.scriptError.sessionsPct),
        sub: 'das sessões',
        hint: 'Sessões em que algum script da página quebrou. Pode travar o botão de doar.',
        delta: deltaPp(k.scriptError.sessionsPct, prev?.scriptError.sessionsPct ?? null),
        unit: 'pp' as const,
        invert: true,
      },
      rate('Cliques de raiva', 'rage', 'Sessões com vários cliques rápidos no mesmo lugar: sinal de frustração (botão que não responde, página lenta).'),
      rate('Cliques mortos', 'dead', 'Sessões com cliques em algo que parece clicável mas não faz nada.'),
      rate('Voltas rápidas', 'quickback', 'Sessões em que a pessoa abriu uma página e voltou logo em seguida.'),
      rate('Rolagem excessiva', 'excessiveScroll', 'Sessões que rolaram a página para cima e para baixo sem parar: a pessoa não acha o que procura.'),
    ];
  });

  private seq = 0;
  private pagesSeq = 0;
  private prevSeq = 0;

  constructor() {
    effect(() => {
      const slug = this.ctx.slug();
      const day = this.day();
      if (slug) untracked(() => void this.fetchSummary(slug, day));
    });
    effect(() => {
      const slug = this.ctx.slug();
      const day = this.day();
      const sort = this.sort();
      if (slug) untracked(() => void this.fetchPages(slug, day, sort));
    });
    // Coleta anterior, para as variações dos indicadores (leitura do banco, não gasta cota).
    effect(() => {
      const slug = this.ctx.slug();
      const prev = this.previousDate();
      untracked(() => void this.fetchPrevious(slug, prev));
    });
  }

  protected reload(): void {
    const slug = this.ctx.slug();
    if (!slug) return;
    void this.fetchSummary(slug, this.day());
    void this.fetchPages(slug, this.day(), this.sort());
  }

  protected reloadPages(): void {
    const slug = this.ctx.slug();
    if (slug) void this.fetchPages(slug, this.day(), this.sort());
  }

  private async fetchSummary(slug: string, day: string | null): Promise<void> {
    const id = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const s = await firstValueFrom(this.api.summary(slug, day));
      if (id === this.seq) this.summary.set(s);
    } catch (err) {
      if (id === this.seq) this.error.set(toApiError(err));
    } finally {
      if (id === this.seq) this.loading.set(false);
    }
  }

  private async fetchPages(slug: string, day: string | null, sort: ClarityPageSort): Promise<void> {
    const id = ++this.pagesSeq;
    this.pagesLoading.set(true);
    this.pagesError.set(null);
    try {
      const p = await firstValueFrom(this.api.pages(slug, { date: day, sort, minSessions: MIN_SESSIONS, limit: PAGE_LIMIT }));
      if (id === this.pagesSeq) this.pages.set(p.configured ? p : null);
    } catch (err) {
      if (id === this.pagesSeq) {
        this.pages.set(null);
        this.pagesError.set(toApiError(err));
      }
    } finally {
      if (id === this.pagesSeq) this.pagesLoading.set(false);
    }
  }

  /** Só grava a resposta mais recente, e do projeto aberto (datas são iguais entre projetos). */
  private async fetchPrevious(slug: string | null, date: string | null): Promise<void> {
    const id = ++this.prevSeq;
    this.previous.set(null);
    if (!slug || !date) return;
    try {
      const s = await firstValueFrom(this.api.summary(slug, date));
      if (id === this.prevSeq && this.ctx.slug() === slug && s.configured && s.snapshotDate === date) this.previous.set(s);
    } catch {
      // sem a anterior, os indicadores só não mostram a variação
    }
  }

  protected setDay(value: string): void {
    const latest = this.data()?.availableDates[0];
    void this.router.navigate([], { queryParams: { dia: value && value !== latest ? value : null }, queryParamsHandling: 'merge' });
  }

  protected setSort(value: string): void {
    void this.router.navigate([], { queryParams: { ordem: value === 'rage' ? null : value }, queryParamsHandling: 'merge' });
  }

  protected async sync(): Promise<void> {
    const slug = this.ctx.slug();
    const c = this.data()?.config;
    if (!slug || !c || this.syncBlocked()) return;
    const go = await this.confirm.ask({
      title: 'Coletar do Clarity agora?',
      description: `A coleta traz as últimas 24 horas e usa ${CALLS_PER_SYNC} das ${c.dailyCallBudget} chamadas diárias da API do Clarity (hoje já foram ${c.callsToday}). Se já houver coleta de hoje, ela é substituída.`,
      confirmLabel: 'Coletar',
    });
    if (!go || this.ctx.slug() !== slug) return;
    this.syncing.set(true);
    try {
      const result = await firstValueFrom(this.api.sync(slug));
      const done = result.plans.filter((p) => p.status === 'ok').length;
      const problems = result.plans.filter((p) => p.status !== 'ok').map((p) => p.message ?? p.status);
      if (done === result.plans.length) toast.success('Coleta concluída');
      else if (done) toast.warning('Coleta parcial', { description: problems.join(' ') });
      else toast.error('Nada foi coletado', { description: problems.join(' ') });
    } catch (err) {
      // O servidor pode ter coletado (e gastado cota) mesmo com erro aqui: a cota é relida abaixo.
      toast.error(toApiError(err).message, { description: 'A coleta pode ter sido concluída no servidor. Confira a cota antes de tentar de novo.' });
    } finally {
      this.syncing.set(false);
    }
    if (this.ctx.slug() !== slug) return;
    if (this.day()) this.setDay('');
    else this.reload();
  }

  /** JSON da coleta (com a anterior e as páginas por volume) para colar numa IA. */
  protected async exportForAi(d: Summary): Promise<void> {
    const slug = this.ctx.slug();
    if (!slug || !d.snapshotDate || this.exporting()) return;
    this.exporting.set(true);
    try {
      const all = await firstValueFrom(this.api.pages(slug, { date: d.snapshotDate, sort: 'sessions', minSessions: 1, limit: 200 }));
      const prev = this.previous();
      downloadJson(
        `clarity-${slug}-${d.snapshotDate}`,
        clarityDigest({
          slug,
          snapshotDate: d.snapshotDate,
          kpis: d.kpis,
          devices: d.devices,
          sources: d.sources,
          pages: all.configured ? all.pages : [],
          truncated: d.truncated,
          previous: prev?.snapshotDate && prev.snapshotDate === this.previousDate() ? { snapshotDate: prev.snapshotDate, kpis: prev.kpis } : null,
        }),
      );
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.exporting.set(false);
    }
  }

  protected dayLabel(day: string): string {
    return formatWall(day, 'date');
  }
  protected readonly dashboardUrl = clarityDashboardUrl;
  protected readonly heatmapsUrl = clarityHeatmapsUrl;
  protected readonly recordingsUrl = clarityRecordingsUrl;
}
