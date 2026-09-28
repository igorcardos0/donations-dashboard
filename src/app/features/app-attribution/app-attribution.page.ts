import { Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight, lucideCircleCheck, lucideCircleDashed, lucideRefreshCw, lucideSearch, lucideSmartphone, lucideTrash2 } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { AppRedirectRecord } from '@core/models';
import { ModulesApi } from '@core/api-services/modules.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { APP_STATUS_LABEL, type AppStatus, MATCH_LABEL, appPlatformLabel, appStatus, appSummary } from '@domain/app-attribution';
import { formatWall } from '@domain/dates';
import { formatCents, formatInt, formatPct } from '@domain/money';
import { periodRange } from '@domain/periods';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { SELECT_INLINE_CLASS } from '@shared/ui/form';
import { KpiCard } from '@shared/ui/kpi-card';
import { PageHeader } from '@shared/ui/page-header';
import { PeriodPicker, type PeriodValue } from '@shared/ui/period-picker';
import { EmptyState, ErrorState } from '@shared/ui/states';

const PAGE_SIZE = 50;

/** Quem saiu da página para o app e depois doou (casado por IP + aparelho). */
@Component({
  selector: 'app-app-attribution-page',
  imports: [HlmButton, HlmInput, HlmSkeleton, NgIcon, KpiCard, PageHeader, PeriodPicker, RouterLink, EmptyState, ErrorState],
  providers: [provideIcons({ lucideRefreshCw, lucideSearch, lucideTrash2, lucideChevronLeft, lucideChevronRight, lucideCircleCheck, lucideCircleDashed, lucideSmartphone })],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <app-page-header
      title="Atribuição do app"
      description="Cada redirect da página para a loja de apps, e a doação que veio depois dele. O casamento é por IP e aparelho: trate como estimativa."
    >
      <button hlmBtn variant="outline" type="button" [disabled]="loading()" (click)="load()">
        <ng-icon name="lucideRefreshCw" [class.animate-spin]="loading()" /> Atualizar
      </button>
    </app-page-header>

    @if (status() === 'error') {
      <div class="rounded-xl border">
        @if (error()?.code === 'not_found') {
          <app-empty-state icon="lucideSmartphone" title="Módulo desligado neste projeto" description="A atribuição do app pode ser ligada em Configurações → Módulos.">
            <a hlmBtn variant="outline" routerLink="../../configuracoes/modulos">Abrir Módulos</a>
          </app-empty-state>
        } @else {
          <app-error-state [error]="error()" (retry)="load()" />
        }
      </div>
    } @else if (status() === 'loading') {
      <hlm-skeleton class="h-24 w-full rounded-xl" />
      <hlm-skeleton class="h-72 w-full rounded-xl" />
    } @else {
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-[14rem] flex-1 sm:max-w-sm">
          <ng-icon name="lucideSearch" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
          <input hlmInput type="search" class="w-full ps-8" placeholder="Doador, e-mail ou txid" aria-label="Buscar" [value]="query()" (input)="query.set($any($event.target).value)" />
        </div>
        <app-period-picker [value]="period()" (changed)="period.set($event)" />
        <label class="sr-only" for="app-status">Status</label>
        <select id="app-status" [class]="selectInline" [value]="statusFilter()" (change)="statusFilter.set($any($event.target).value)">
          <option value="">Todos os status</option>
          <option value="donated">Doou</option>
          <option value="pending">Pendente</option>
        </select>
        <label class="sr-only" for="app-platform">Plataforma</label>
        <select id="app-platform" [class]="selectInline" [value]="platform()" (change)="platform.set($any($event.target).value)">
          <option value="">Todas as plataformas</option>
          <option value="android">Android</option>
          <option value="ios">iOS</option>
          <option value="desktop">Computador</option>
        </select>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <app-kpi-card label="Redirects" [value]="int(summary().redirects)" />
        <app-kpi-card label="Doaram depois" [value]="int(summary().donated)" [sub]="pct(summary().rate) + ' dos redirects'" />
        <app-kpi-card label="Arrecadado" [value]="money(summary().valueCents)" />
        <app-kpi-card label="Pendentes" [value]="int(summary().redirects - summary().donated)" sub="sem doação casada ainda" />
      </div>

      @if (canDelete() && selected().size) {
        <div class="bg-muted/60 flex flex-wrap items-center gap-3 rounded-lg px-3 py-2 text-sm" role="region" aria-label="Ações em lote">
          <span>{{ selected().size }} selecionado(s)</span>
          <button hlmBtn variant="ghost" size="sm" type="button" (click)="selected.set(emptySet())">Limpar seleção</button>
          <button hlmBtn variant="destructive" size="sm" type="button" class="ms-auto" (click)="removeSelected()"><ng-icon name="lucideTrash2" /> Excluir</button>
        </div>
      }

      <div class="ring-foreground/10 relative overflow-x-auto rounded-xl ring-1">
        <table class="w-full min-w-[56rem] text-sm">
          <caption class="sr-only">Redirects para o app</caption>
          <thead class="bg-muted/40">
            <tr class="text-muted-foreground text-left text-xs">
              @if (canDelete()) {
                <th scope="col" class="w-10 px-3 py-2.5">
                  <input type="checkbox" class="accent-foreground size-4" aria-label="Selecionar todos desta página" [checked]="pageAllSelected()" (change)="togglePage($any($event.target).checked)" />
                </th>
              }
              <th scope="col" class="px-3 py-2.5 font-medium">Redirect</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Plataforma</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Status</th>
              <th scope="col" class="px-3 py-2.5 text-right font-medium">Valor</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Pago em</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Doador</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Casado por</th>
              <th scope="col" class="px-3 py-2.5 font-medium">txid</th>
            </tr>
          </thead>
          <tbody class="tabular">
            @for (r of pageRows(); track r.cid) {
              @let st = statusOf(r);
              <tr class="border-t" [class.bg-muted/60]="selected().has(r.cid)">
                @if (canDelete()) {
                  <td class="px-3 py-2">
                    <input type="checkbox" class="accent-foreground size-4" [attr.aria-label]="'Selecionar redirect de ' + wall(r.data)" [checked]="selected().has(r.cid)" (change)="toggle(r.cid)" />
                  </td>
                }
                <td class="px-3 py-2 whitespace-nowrap">{{ wall(r.data) }}</td>
                <td class="px-3 py-2">{{ platformLabel(r.platform) }}</td>
                <td class="px-3 py-2">
                  <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" [class]="st === 'pending' ? 'bg-muted text-muted-foreground' : 'bg-status-good/12 text-status-good-text'">
                    <ng-icon [name]="st === 'pending' ? 'lucideCircleDashed' : 'lucideCircleCheck'" class="text-[12px]" aria-hidden="true" />{{ statusLabel[st] }}
                  </span>
                </td>
                <td class="px-3 py-2 text-right">{{ r.amountCents !== null ? money(r.amountCents) : '—' }}</td>
                <td class="px-3 py-2 whitespace-nowrap">{{ wall(r.paidAt) }}</td>
                <td class="max-w-[14rem] px-3 py-2">
                  <span class="block truncate">{{ r.donorName || '—' }}</span>
                  @if (r.donorEmail) {
                    <span class="text-muted-foreground block truncate text-xs">{{ r.donorEmail }}</span>
                  }
                </td>
                <td class="px-3 py-2">{{ r.matchType ? (matchLabel[r.matchType] ?? r.matchType) : '—' }}</td>
                <td class="max-w-[10rem] truncate px-3 py-2 font-mono text-xs" [title]="r.txid ?? ''">{{ r.txid || '—' }}</td>
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="canDelete() ? 9 : 8" class="text-muted-foreground px-3 py-10 text-center">
                  {{ records().length ? 'Nenhum redirect para os filtros atuais.' : 'Nenhum redirect ainda.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (filtered().length > pageSize) {
        <nav class="flex items-center justify-end gap-2 text-sm" aria-label="Paginação">
          <span class="text-muted-foreground tabular me-2">Página {{ page() }} de {{ pages() }}</span>
          <button hlmBtn variant="outline" size="icon-sm" type="button" aria-label="Página anterior" [disabled]="page() <= 1" (click)="page.set(page() - 1)"><ng-icon name="lucideChevronLeft" /></button>
          <button hlmBtn variant="outline" size="icon-sm" type="button" aria-label="Próxima página" [disabled]="page() >= pages()" (click)="page.set(page() + 1)"><ng-icon name="lucideChevronRight" /></button>
        </nav>
      }
    }
  `,
})
export class AppAttributionPage {
  private readonly session = inject(SessionService);
  private readonly api = inject(ModulesApi);
  private readonly ctx = inject(ProjectContext);
  private readonly confirm = inject(ConfirmService);
  protected readonly selectInline = SELECT_INLINE_CLASS;
  protected readonly statusLabel = APP_STATUS_LABEL;
  protected readonly matchLabel = MATCH_LABEL;
  protected readonly pageSize = PAGE_SIZE;

  protected readonly records = signal<AppRedirectRecord[]>([]);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loading = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly query = signal('');
  protected readonly statusFilter = signal<'' | 'donated' | 'pending'>('');
  protected readonly platform = signal('');
  protected readonly period = signal<PeriodValue>({ period: 'last30', from: null, to: null, dayTz: 'sp' });
  protected readonly selected = signal(new Set<string>());
  protected readonly canDelete = computed(() => this.session.can('app.delete'));

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const p = this.period();
    const range = periodRange(p.period, Date.now(), { from: p.from, to: p.to });
    return this.records().filter((r) => {
      const day = r.data.slice(0, 10);
      if (range && (day < range.from || day > range.to)) return false;
      if (this.platform() && r.platform !== this.platform()) return false;
      if (this.statusFilter() === 'donated' && r.event !== 'paid') return false;
      if (this.statusFilter() === 'pending' && r.event === 'paid') return false;
      return !q || [r.donorName, r.donorEmail, r.txid].some((v) => (v ?? '').toLowerCase().includes(q));
    });
  });
  protected readonly summary = computed(() => appSummary(this.filtered()));
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
  protected readonly page = linkedSignal({ source: this.filtered, computation: () => 1 });
  protected readonly pageRows = computed(() => {
    const p = Math.min(this.page(), this.pages());
    return this.filtered().slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
  });
  protected readonly pageAllSelected = computed(() => this.pageRows().length > 0 && this.pageRows().every((r) => this.selected().has(r.cid)));

  constructor() {
    effect(() => {
      if (this.ctx.slug()) untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const slug = this.ctx.slug();
    if (!slug) return;
    this.loading.set(true);
    if (!this.records().length) this.status.set('loading');
    try {
      this.records.set((await firstValueFrom(this.api.appRedirects(slug))).records);
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    } finally {
      this.loading.set(false);
    }
  }

  protected statusOf(r: AppRedirectRecord): AppStatus {
    return appStatus(r);
  }
  protected platformLabel = appPlatformLabel;
  protected wall(v: string | null): string {
    return formatWall(v);
  }
  protected readonly int = formatInt;
  protected pct(v: number): string {
    return formatPct(v * 100);
  }
  protected money(cents: number): string {
    return formatCents(cents, 'BRL');
  }
  protected emptySet(): Set<string> {
    return new Set();
  }

  protected toggle(cid: string): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (next.has(cid)) next.delete(cid);
      else next.add(cid);
      return next;
    });
  }

  protected togglePage(on: boolean): void {
    this.selected.update((s) => {
      const next = new Set(s);
      for (const r of this.pageRows()) {
        if (on) next.add(r.cid);
        else next.delete(r.cid);
      }
      return next;
    });
  }

  protected async removeSelected(): Promise<void> {
    const cids = [...this.selected()];
    const ok = await this.confirm.ask({
      title: `Excluir ${cids.length} redirect(s)?`,
      description: 'Os registros de atribuição selecionados serão apagados. As doações em si não são afetadas.',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    try {
      const n = await firstValueFrom(this.api.deleteAppRedirects(this.ctx.slug()!, cids));
      this.records.update((list) => list.filter((r) => !this.selected().has(r.cid)));
      this.selected.set(new Set());
      toast.success(`${n} registro(s) excluído(s)`);
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }
}
