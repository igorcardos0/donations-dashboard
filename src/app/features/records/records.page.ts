import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowUp,
  lucideChevronLeft,
  lucideChevronRight,
  lucideDownload,
  lucideRefreshCw,
  lucideSearch,
  lucideSlidersHorizontal,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmKbd } from '@spartan-ng/helm/kbd';
import type { IshLunaRecord } from '@core/models';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { brlEquivalent, formatInt, formatMoney } from '@domain/money';
import { type FilterChip, type RecordsView, advancedFilterCount, periodSummary } from '@domain/records-filters';
import { FilterChips } from '@shared/ui/filter-chips';
import { PageHeader } from '@shared/ui/page-header';
import { PeriodPicker, type PeriodValue } from '@shared/ui/period-picker';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { ColumnManager } from './column-manager';
import { FiltersSheet } from './filters-sheet';
import { RecordDrawer } from './record-drawer';
import { RecordsActions } from './records-actions';
import { type RowAction, RecordsTable } from './records-table';
import { PAGE_SIZE, RecordsStore } from './records.store';

/**
 * Doações: a lista de checkouts e pagamentos do projeto.
 * Barra enxuta (busca + período + visões) e filtros avançados num painel lateral.
 */
@Component({
  selector: 'app-records-page',
  imports: [
    PageHeader,
    PeriodPicker,
    FilterChips,
    ColumnManager,
    FiltersSheet,
    RecordsTable,
    RecordDrawer,
    EmptyState,
    ErrorState,
    HlmButton,
    HlmDropdownMenuImports,
    HlmKbd,
    NgIcon,
    RouterLink,
  ],
  providers: [
    RecordsStore,
    RecordsActions,
    provideIcons({
      lucideSearch,
      lucideSlidersHorizontal,
      lucideDownload,
      lucideRefreshCw,
      lucideX,
      lucideTrash2,
      lucideChevronLeft,
      lucideChevronRight,
      lucideArrowUp,
    }),
  ],
  host: { class: 'flex flex-col gap-4', '(document:keydown)': 'onKey($event)' },
  template: `
    <app-page-header title="Doações" [description]="subtitle()">
      <app-period-picker [value]="periodValue()" [projectOffset]="ctx.utmifyOffset()" (changed)="setPeriod($event)" />
      <button hlmBtn variant="outline" [hlmDropdownMenuTrigger]="exportMenu" align="end" aria-label="Exportar CSV">
        <ng-icon name="lucideDownload" /> <span class="hidden sm:inline">Exportar</span>
      </button>
      <ng-template #exportMenu>
        <hlm-dropdown-menu class="w-72">
          <hlm-dropdown-menu-label>Exportar CSV (Excel)</hlm-dropdown-menu-label>
          <button hlmDropdownMenuItem (triggered)="actions.export('filtered', 'visible')">
            <span class="flex flex-col">
              <span>Filtro atual · colunas visíveis</span>
              <span class="text-muted-foreground text-xs">{{ totalText() }} registros</span>
            </span>
          </button>
          <button hlmDropdownMenuItem (triggered)="actions.export('filtered', 'all')">Filtro atual · todas as colunas</button>
          <hlm-dropdown-menu-separator />
          <button hlmDropdownMenuItem (triggered)="actions.export('all', 'all')">
            <span class="flex flex-col">
              <span>Tudo do projeto</span>
              <span class="text-muted-foreground text-xs">até 5.000 registros mais recentes</span>
            </span>
          </button>
        </hlm-dropdown-menu>
      </ng-template>
    </app-page-header>

    <!-- Visões -->
    <nav class="-mx-1 flex gap-1 overflow-x-auto border-b px-1" aria-label="Visões">
      @for (v of store.views(); track v.key) {
        <button
          type="button"
          class="focus-visible:ring-ring/50 relative -mb-px shrink-0 border-b-2 px-2.5 py-2 text-sm sm:px-3 font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2"
          [class]="store.view() === v.key ? 'border-foreground text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent'"
          [attr.aria-current]="store.view() === v.key ? 'page' : null"
          [title]="v.hint"
          (click)="setView(v.key)"
        >
          {{ v.label }}
        </button>
      }
      @if (store.modules().manualRecords && session.can('manual.view')) {
        <a routerLink="manuais" class="text-muted-foreground hover:text-foreground shrink-0 px-3 py-2 text-sm font-medium whitespace-nowrap">Manuais</a>
      }
      @if (store.modules().appAttribution && session.can('app.view')) {
        <a routerLink="app" class="text-muted-foreground hover:text-foreground shrink-0 px-3 py-2 text-sm font-medium whitespace-nowrap">App</a>
      }
    </nav>

    <!-- Barra de ferramentas -->
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative min-w-[14rem] flex-1 sm:max-w-md">
        <ng-icon name="lucideSearch" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
        <input
          #search
          type="search"
          class="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 h-8 w-full rounded-lg border ps-8 pe-10 text-sm outline-none focus-visible:ring-3"
          placeholder="Nome, telefone, e-mail, ID do lead ou campanha"
          aria-label="Buscar doações"
          [value]="searchDraft()"
          (input)="onSearch($any($event.target).value)"
          (keydown.escape)="onSearch(''); search.blur()"
        />
        <kbd hlmKbd class="absolute top-1/2 right-2 hidden -translate-y-1/2 sm:inline-flex">/</kbd>
      </div>
      <button hlmBtn variant="outline" type="button" (click)="filtersOpen.set(true)" [attr.aria-label]="'Filtros' + (filterCount() ? ' (' + filterCount() + ' ativos)' : '')">
        <ng-icon name="lucideSlidersHorizontal" /> Filtros
        @if (filterCount()) {
          <span class="bg-primary text-primary-foreground rounded-full px-1.5 text-xs">{{ filterCount() }}</span>
        }
      </button>
      <!-- No celular a lista é de cards, sem colunas para escolher. -->
      <app-column-manager class="hidden md:contents" />
      <button hlmBtn variant="ghost" size="icon" type="button" aria-label="Atualizar agora" (click)="store.records.refresh()">
        <ng-icon name="lucideRefreshCw" [class.animate-spin]="busy()" />
      </button>
    </div>

    @if (store.chips().length || store.lockedChips().length) {
      <app-filter-chips [chips]="store.chips()" [locked]="store.lockedChips()" (remove)="removeChip($event)" (clearAll)="store.clearAll()" />
    }

    <!-- Resumo do filtro atual -->
    <div class="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      @if (store.summary(); as s) {
        <span><strong class="text-foreground tabular">{{ totalText() }}</strong> registros</span>
        <span><strong class="text-foreground tabular">{{ int(s.paidCount) }}</strong> pagos</span>
        <span><strong class="text-foreground tabular">{{ money(s.paidValue, s.currency) }}</strong> arrecadado</span>
        @if (brl(s); as b) {
          <span class="text-xs">{{ b }}</span>
        }
      } @else {
        <span>Carregando…</span>
      }
    </div>

    @if (store.newCount() > 0) {
      <div class="pointer-events-none sticky top-16 z-20 -my-2 flex justify-center">
        <button hlmBtn size="sm" type="button" class="pointer-events-auto shadow-lg" (click)="store.showNew()">
          <ng-icon name="lucideArrowUp" /> {{ store.newCount() }} {{ store.newCount() === 1 ? 'novo registro' : 'novos registros' }} · Mostrar
        </button>
      </div>
    }

    @if (store.records.error() && store.records.data()) {
      <app-error-state [error]="store.records.error()" [compact]="true" (retry)="store.records.refresh()" />
    }

    @if (store.records.error() && !store.records.data()) {
      <div class="rounded-lg border"><app-error-state [error]="store.records.error()" (retry)="store.records.refresh()" /></div>
    } @else if (store.records.data() && !store.rows().length) {
      <div class="rounded-lg border">
        @if (hasFilters()) {
          <app-empty-state icon="lucideSearch" title="Nenhum registro corresponde aos filtros" description="Tente outro período ou remova algum filtro.">
            <button hlmBtn variant="outline" type="button" (click)="clearAll()">Limpar filtros</button>
          </app-empty-state>
        } @else {
          <app-empty-state title="Nenhum registro neste período" [description]="'Ainda não houve checkouts ou doações em: ' + period() + '.'" />
        }
      </div>
    } @else {
      <app-records-table (open)="open($event)" (action)="onAction($event)" (edit)="actions.editField($event.record, $event.field, $event.value)" />

      @if (store.total() > 0) {
        <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span class="text-muted-foreground tabular">{{ rangeText() }}</span>
          <div class="flex items-center gap-1">
            <button hlmBtn variant="outline" size="sm" type="button" [disabled]="store.page() <= 1" (click)="store.goToPage(store.page() - 1)">
              <ng-icon name="lucideChevronLeft" /> Anterior
            </button>
            <span class="text-muted-foreground px-2">Página {{ store.page() }} de {{ store.pageCount() }}</span>
            <button hlmBtn variant="outline" size="sm" type="button" [disabled]="store.page() >= store.pageCount()" (click)="store.goToPage(store.page() + 1)">
              Próxima <ng-icon name="lucideChevronRight" />
            </button>
          </div>
        </div>
      }
    }

    @if (store.selection().size) {
      <div
        class="bg-popover text-popover-foreground ring-foreground/10 fixed inset-x-3 bottom-4 z-30 mx-auto flex max-w-xl items-center gap-2 rounded-xl p-2 ps-4 shadow-xl ring-1"
        role="region"
        aria-label="Ações em lote"
      >
        <span class="flex-1 text-sm font-medium">{{ store.selection().size }} selecionado{{ store.selection().size > 1 ? 's' : '' }}</span>
        <button hlmBtn variant="ghost" size="sm" type="button" (click)="actions.export('selected', 'visible')"><ng-icon name="lucideDownload" /> Exportar</button>
        @if (session.can('registros.delete')) {
          <button hlmBtn variant="destructive" size="sm" type="button" (click)="actions.deleteSelected()"><ng-icon name="lucideTrash2" /> Excluir</button>
        }
        <button hlmBtn variant="ghost" size="icon-sm" type="button" aria-label="Limpar seleção" (click)="store.clearSelection()"><ng-icon name="lucideX" /></button>
      </div>
    }

    <app-filters-sheet [open]="filtersOpen()" (openChange)="filtersOpen.set($event)" />
    <app-record-drawer (closed)="store.openRecord(null)" />
  `,
})
export class RecordsPage {
  protected readonly store = inject(RecordsStore);
  protected readonly actions = inject(RecordsActions);
  protected readonly ctx = inject(ProjectContext);
  protected readonly session = inject(SessionService);
  private readonly searchEl = viewChild<ElementRef<HTMLInputElement>>('search');

  protected readonly filtersOpen = signal(false);
  protected readonly searchDraft = signal(this.store.filters().search);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // URL → campo de busca (voltar/avançar, troca de projeto).
    effect(() => {
      const q = this.store.filters().search;
      untracked(() => {
        if (q !== this.searchDraft().trim() && !this.searchTimer) this.searchDraft.set(q);
      });
    });
  }

  protected readonly periodValue = computed<PeriodValue>(() => {
    const f = this.store.filters();
    return { period: f.period, from: f.from, to: f.to, dayTz: f.dayTz };
  });
  protected readonly period = computed(() => periodSummary(this.store.filters()).toLowerCase());
  protected readonly subtitle = computed(() => `${this.ctx.project()?.name ?? ''} · ${periodSummary(this.store.filters())}`);
  protected readonly filterCount = computed(() => advancedFilterCount(this.store.filters()));
  protected readonly hasFilters = computed(() => this.filterCount() > 0 || !!this.store.filters().search.trim());
  protected readonly busy = computed(() => ['refreshing', 'updating'].includes(this.store.records.status()));
  protected readonly totalText = computed(() => formatInt(this.store.total()));
  protected readonly rangeText = computed(() => {
    const total = this.store.total();
    if (!total) return '';
    const start = (this.store.page() - 1) * PAGE_SIZE + 1;
    const end = Math.min(total, this.store.page() * PAGE_SIZE);
    return `${formatInt(start)}–${formatInt(end)} de ${formatInt(total)}`;
  });

  protected setPeriod(v: PeriodValue): void {
    this.store.update({ period: v.period, from: v.from, to: v.to, dayTz: v.dayTz });
  }

  protected setView(view: RecordsView): void {
    this.store.clearSelection();
    this.store.update({ view });
  }

  protected onSearch(value: string): void {
    this.searchDraft.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.store.update({ search: value.trim() });
    }, 350);
  }

  protected clearAll(): void {
    this.searchDraft.set('');
    this.store.update({ ...this.clearedAdvanced(), search: '' });
  }

  private clearedAdvanced() {
    return {
      event: null,
      campaigns: [],
      causes: [],
      gateways: [],
      countries: [],
      domains: [],
      slugs: [],
      pixKeys: [],
      phone: null,
      fee: null,
      matchSource: null,
      valueMin: null,
      valueMax: null,
      paidFrom: null,
      paidTo: null,
    };
  }

  protected removeChip(chip: FilterChip): void {
    this.store.update(chip.clear);
  }

  protected open(r: IshLunaRecord): void {
    this.store.openRecord(r.leadId);
  }

  protected onAction(a: RowAction): void {
    if (a.kind === 'mark-paid') void this.actions.markPaid(a.record);
    else void this.actions.dispatch(a.record);
  }

  protected onKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      this.searchEl()?.nativeElement.focus();
    }
  }

  protected int = formatInt;
  protected money = (v: number, c: string) => formatMoney(v, c);
  protected brl = (s: { paidValue: number; currency: string; brlRate: number | null }) => brlEquivalent(s.paidValue, s.currency, s.brlRate);
}
