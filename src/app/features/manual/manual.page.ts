import { Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight, lucideColumns3, lucideDownload, lucideFileText, lucidePlus, lucideSearch, lucideTrash2 } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { ManualField, ManualRecord } from '@core/models';
import { ModulesApi } from '@core/api-services/modules.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { type CsvCell, csvNumber, downloadCsv } from '@domain/csv';
import { formatInstantSp, spWall, todaySp, ymd } from '@domain/dates';
import { displayManualValue, manualHaystack, sumField } from '@domain/manual-fields';
import { formatInt, formatMoney } from '@domain/money';
import { periodRange } from '@domain/periods';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { KpiCard } from '@shared/ui/kpi-card';
import { PageHeader } from '@shared/ui/page-header';
import { PeriodPicker, type PeriodValue } from '@shared/ui/period-picker';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { ManualFieldsDialog, ManualRecordDialog } from './manual-dialogs';

const PAGE_SIZE = 25;

/** Registros manuais: tabela com os campos definidos pelo projeto. */
@Component({
  selector: 'app-manual-page',
  imports: [HlmButton, HlmDropdownMenuImports, HlmInput, HlmSkeleton, NgIcon, KpiCard, PageHeader, PeriodPicker, RouterLink, EmptyState, ErrorState],
  providers: [provideIcons({ lucidePlus, lucideSearch, lucideDownload, lucideColumns3, lucideTrash2, lucideChevronLeft, lucideChevronRight, lucideFileText })],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <app-page-header title="Registros manuais" description="Doações e informações lançadas à mão, com campos definidos pelo projeto.">
      @if (status() === 'ready') {
        <button hlmBtn variant="outline" [hlmDropdownMenuTrigger]="exportMenu" align="end" aria-label="Exportar CSV">
          <ng-icon name="lucideDownload" /> <span class="hidden sm:inline">Exportar</span>
        </button>
        <ng-template #exportMenu>
          <hlm-dropdown-menu class="w-64">
            <button hlmDropdownMenuItem [disabled]="!filtered().length" (triggered)="export(true)">Filtro atual ({{ int(filtered().length) }})</button>
            <button hlmDropdownMenuItem [disabled]="!records().length" (triggered)="export(false)">Todos ({{ int(records().length) }})</button>
          </hlm-dropdown-menu>
        </ng-template>
        @if (session.can('manual.fields')) {
          <button hlmBtn variant="outline" type="button" (click)="manageFields()"><ng-icon name="lucideColumns3" /> Campos</button>
        }
        @if (session.can('manual.create')) {
          <button hlmBtn type="button" [disabled]="!fields().length" (click)="insert()"><ng-icon name="lucidePlus" /> Inserir registro</button>
        }
      }
    </app-page-header>

    @if (status() === 'error') {
      <div class="rounded-xl border">
        @if (error()?.code === 'not_found') {
          <app-empty-state icon="lucideFileText" title="Módulo desligado neste projeto" description="Os registros manuais podem ser ligados em Configurações → Módulos.">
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
        <div class="relative min-w-[14rem] flex-1 sm:max-w-md">
          <ng-icon name="lucideSearch" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
          <input hlmInput type="search" class="w-full ps-8" placeholder="Buscar: nome, valor, CNPJ…" aria-label="Buscar registros manuais" [value]="query()" (input)="query.set($any($event.target).value)" />
        </div>
        <app-period-picker [value]="period()" [exclude]="[]" (changed)="period.set($event)" />
        @if (query() || period().period !== 'max') {
          <button hlmBtn variant="ghost" type="button" (click)="clearFilters()">Limpar</button>
        }
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <app-kpi-card label="Registros" [value]="int(filtered().length)" [sub]="filtered().length === records().length ? 'no total' : 'de ' + int(records().length)" />
        @for (t of totals(); track t.key) {
          <app-kpi-card [label]="t.label" [value]="money(t.total)" sub="soma no filtro" />
        }
      </div>

      @if (!fields().length) {
        <div class="rounded-xl border">
          <app-empty-state icon="lucideColumns3" title="Nenhum campo definido" description="Crie os campos (colunas) antes de inserir registros.">
            @if (session.can('manual.fields')) {
              <button hlmBtn type="button" (click)="manageFields()">Criar campos</button>
            }
          </app-empty-state>
        </div>
      } @else {
        @if (canDelete() && selected().size) {
          <div class="bg-muted/60 flex flex-wrap items-center gap-3 rounded-lg px-3 py-2 text-sm" role="region" aria-label="Ações em lote">
            <span>{{ selected().size }} selecionado(s)</span>
            <button hlmBtn variant="ghost" size="sm" type="button" (click)="clearSelection()">Limpar seleção</button>
            <button hlmBtn variant="destructive" size="sm" type="button" class="ms-auto" (click)="removeSelected()"><ng-icon name="lucideTrash2" /> Excluir</button>
          </div>
        }
        <div class="ring-foreground/10 relative overflow-x-auto rounded-xl ring-1">
          <table class="w-full text-sm">
            <caption class="sr-only">Registros manuais</caption>
            <thead class="bg-muted/40">
              <tr class="text-muted-foreground text-left text-xs">
                @if (canDelete()) {
                  <th scope="col" class="w-10 px-3 py-2.5">
                    <input type="checkbox" class="accent-foreground size-4" aria-label="Selecionar todos desta página" [checked]="pageAllSelected()" [indeterminate]="pageSomeSelected()" (change)="togglePage($any($event.target).checked)" />
                  </th>
                }
                <th scope="col" class="px-3 py-2.5 font-medium whitespace-nowrap">Data</th>
                @for (f of fields(); track f.id) {
                  <th scope="col" class="px-3 py-2.5 font-medium whitespace-nowrap" [class.text-right]="f.type === 'number'">{{ f.label }}</th>
                }
              </tr>
            </thead>
            <tbody class="tabular">
              @for (r of pageRows(); track r.id) {
                <tr class="hover:bg-muted/40 border-t" [class.bg-muted/60]="selected().has(r.id)">
                  @if (canDelete()) {
                    <td class="px-3 py-2">
                      <input type="checkbox" class="accent-foreground size-4" [attr.aria-label]="'Selecionar registro de ' + date(r)" [checked]="selected().has(r.id)" (change)="toggle(r.id)" />
                    </td>
                  }
                  <td class="px-3 py-2 whitespace-nowrap">{{ date(r) }}</td>
                  @for (f of fields(); track f.id) {
                    <td class="max-w-[18rem] truncate px-3 py-2" [class.text-right]="f.type === 'number'" [title]="show(f, r)">{{ show(f, r) }}</td>
                  }
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="fields().length + (canDelete() ? 2 : 1)" class="text-muted-foreground px-3 py-10 text-center">
                    {{ records().length ? 'Nenhum registro para os filtros atuais.' : 'Nenhum registro manual ainda.' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (filtered().length > pageSize) {
          <nav class="flex items-center justify-end gap-2 text-sm" aria-label="Paginação">
            <span class="text-muted-foreground tabular me-2">{{ rangeText() }}</span>
            <button hlmBtn variant="outline" size="icon-sm" type="button" aria-label="Página anterior" [disabled]="page() <= 1" (click)="page.set(page() - 1)"><ng-icon name="lucideChevronLeft" /></button>
            <button hlmBtn variant="outline" size="icon-sm" type="button" aria-label="Próxima página" [disabled]="page() >= pages()" (click)="page.set(page() + 1)"><ng-icon name="lucideChevronRight" /></button>
          </nav>
        }
      }
    }
  `,
})
export class ManualPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ModulesApi);
  private readonly ctx = inject(ProjectContext);
  private readonly dialog = inject(HlmDialogService);
  private readonly confirm = inject(ConfirmService);
  protected readonly pageSize = PAGE_SIZE;

  protected readonly fields = signal<ManualField[]>([]);
  protected readonly records = signal<ManualRecord[]>([]);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<ApiError | null>(null);
  protected readonly query = signal('');
  protected readonly period = signal<PeriodValue>({ period: 'max', from: null, to: null, dayTz: 'sp' });
  protected readonly selected = signal(new Set<number>());
  protected readonly canDelete = computed(() => this.session.can('manual.delete'));

  private readonly range = computed(() => {
    const p = this.period();
    return periodRange(p.period, Date.now(), { from: p.from, to: p.to });
  });
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const r = this.range();
    const fields = this.fields();
    return this.records().filter((rec) => {
      if (r) {
        const day = this.day(rec);
        if (day < r.from || day > r.to) return false;
      }
      return !q || manualHaystack(fields, rec, this.date(rec)).includes(q);
    });
  });
  protected readonly totals = computed(() =>
    this.fields()
      .filter((f) => f.type === 'number')
      .map((f) => ({ key: f.key, label: f.label, total: sumField(this.filtered(), f.key) })),
  );
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
  /** Volta à página 1 quando o filtro muda. */
  protected readonly page = linkedSignal({ source: this.filtered, computation: () => 1 });
  protected readonly pageRows = computed(() => {
    const p = Math.min(this.page(), this.pages());
    return this.filtered().slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
  });
  protected readonly pageAllSelected = computed(() => this.pageRows().length > 0 && this.pageRows().every((r) => this.selected().has(r.id)));
  protected readonly pageSomeSelected = computed(() => !this.pageAllSelected() && this.pageRows().some((r) => this.selected().has(r.id)));
  protected readonly rangeText = computed(() => {
    const start = (Math.min(this.page(), this.pages()) - 1) * PAGE_SIZE;
    return `${start + 1}–${start + this.pageRows().length} de ${formatInt(this.filtered().length)}`;
  });

  constructor() {
    effect(() => {
      if (this.ctx.slug()) untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const slug = this.ctx.slug();
    if (!slug) return;
    this.status.set('loading');
    this.selected.set(new Set());
    try {
      const { fields, records } = await firstValueFrom(this.api.manual(slug));
      this.fields.set([...fields].sort((a, b) => a.position - b.position || a.id - b.id));
      this.records.set(records);
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  private day(r: ManualRecord): string {
    return r.createdAt ? ymd(spWall(Date.parse(r.createdAt))) : todaySp(Date.now());
  }
  protected date(r: ManualRecord): string {
    return formatInstantSp(r.createdAt);
  }
  protected show(f: ManualField, r: ManualRecord): string {
    return displayManualValue(f, r.data[f.key]);
  }
  protected readonly int = formatInt;
  protected money(v: number): string {
    return formatMoney(v, 'BRL');
  }

  protected clearSelection(): void {
    this.selected.set(new Set());
  }

  protected clearFilters(): void {
    this.query.set('');
    this.period.set({ period: 'max', from: null, to: null, dayTz: 'sp' });
  }

  protected toggle(id: number): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected togglePage(on: boolean): void {
    this.selected.update((s) => {
      const next = new Set(s);
      for (const r of this.pageRows()) {
        if (on) next.add(r.id);
        else next.delete(r.id);
      }
      return next;
    });
  }

  protected async insert(): Promise<void> {
    const slug = this.ctx.slug()!;
    const ref = this.dialog.open<ManualRecord | undefined, { slug: string; fields: ManualField[] }>(ManualRecordDialog, {
      context: { slug, fields: this.fields() },
      contentClass: 'sm:max-w-xl',
    });
    const created = await firstValueFrom(ref.closed$);
    if (!created) return;
    this.records.update((list) => [created, ...list]);
    toast.success('Registro salvo');
  }

  protected async manageFields(): Promise<void> {
    const slug = this.ctx.slug()!;
    const ref = this.dialog.open<boolean, { slug: string; fields: ManualField[] }>(ManualFieldsDialog, {
      context: { slug, fields: this.fields() },
      contentClass: 'sm:max-w-2xl',
    });
    if (await firstValueFrom(ref.closed$)) await this.load();
  }

  protected async removeSelected(): Promise<void> {
    const ids = [...this.selected()];
    const ok = await this.confirm.ask({
      title: `Excluir ${ids.length} registro(s)?`,
      description: 'Os registros selecionados serão apagados. Não dá para desfazer.',
      confirmLabel: 'Excluir',
      destructive: true,
      typeToConfirm: ids.length > 20 ? this.ctx.slug() : null,
    });
    if (!ok) return;
    try {
      const n = await firstValueFrom(this.api.deleteManual(this.ctx.slug()!, ids));
      this.records.update((list) => list.filter((r) => !this.selected().has(r.id)));
      this.selected.set(new Set());
      toast.success(`${n} registro(s) excluído(s)`);
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }

  protected export(onlyFiltered: boolean): void {
    const fields = this.fields();
    const rows = (onlyFiltered ? this.filtered() : this.records()).map((r) => [
      this.date(r),
      ...fields.map((f): CsvCell => {
        const v = r.data[f.key];
        if (v === null || v === undefined || v === '') return '';
        return f.type === 'number' && Number.isFinite(Number(v)) ? csvNumber(Number(v)) : displayManualValue(f, v);
      }),
    ]);
    downloadCsv(`registros_manuais_${this.ctx.slug()}_${onlyFiltered ? 'filtro' : 'todos'}_${todaySp(Date.now())}`, ['Data', ...fields.map((f) => f.label)], rows);
  }
}
