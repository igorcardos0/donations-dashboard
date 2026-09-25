import { Component, computed, inject, output } from '@angular/core';
import {
  type ColumnDef,
  columnOrderingFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  injectTable,
  tableFeatures,
} from '@tanstack/angular-table';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucideCircleCheck, lucideExternalLink, lucideSend } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import type { IshLunaRecord } from '@core/models';
import { LiveService } from '@core/realtime/live.service';
import { campaignLabel } from '@domain/campaign-label';
import { formatWall, relativeFromWall } from '@domain/dates';
import { maskPhone } from '@domain/phone';
import { donorName, gatewayLabel, isConfirmedPaid, isSent } from '@domain/record-rules';
import { StatusBadge } from '@shared/ui/status-badge';
import { CopyButton } from '@shared/ui/copy-button';
import { COLUMNS, COLUMN_BY_ID, type RecordColumn, journeyLabel, moneyOf, pageLabel } from './columns';
import { InlineEdit } from './inline-edit';
import { RecordsStore } from './records.store';
import { SendStatus } from './send-status';

const features = tableFeatures({ columnVisibilityFeature, columnOrderingFeature, columnSizingFeature, columnResizingFeature });

const columnDefs: ColumnDef<typeof features, IshLunaRecord>[] = COLUMNS.map((c) => ({
  id: c.id,
  header: c.label,
  size: c.size,
  minSize: c.minSize ?? 70,
  maxSize: 640,
  enableResizing: !c.fixed,
}));

export interface RowAction {
  kind: 'mark-paid' | 'dispatch';
  record: IshLunaRecord;
}

/**
 * Tabela de doações (TanStack Table v9 só para o modelo de colunas: ordem,
 * visibilidade e largura). Paginação é no servidor.
 */
@Component({
  selector: 'app-records-table',
  imports: [HlmButton, HlmSkeleton, HlmTooltip, NgIcon, StatusBadge, CopyButton, InlineEdit, SendStatus],
  providers: [provideIcons({ lucideChevronRight, lucideSend, lucideCircleCheck, lucideExternalLink })],
  host: { class: 'block' },
  template: `
    <!-- Desktop: tabela -->
    <div class="hidden md:block">
      <div class="relative max-h-[calc(100svh-15rem)] overflow-auto rounded-lg border" role="region" aria-label="Tabela de doações" tabindex="0">
        <table class="w-full text-sm" [style.min-width.px]="table.getTotalSize()" style="table-layout: fixed">
          <caption class="sr-only">Doações e checkouts do período. Clique numa linha para ver os detalhes.</caption>
          <thead class="bg-muted/80 supports-backdrop-filter:bg-muted/60 sticky top-0 z-10 backdrop-blur">
            @for (group of table.getHeaderGroups(); track group.id) {
              <tr>
                @for (header of group.headers; track header.id) {
                  <th
                    scope="col"
                    class="text-muted-foreground relative h-9 border-b px-3 text-left text-xs font-medium whitespace-nowrap select-none"
                    [class.text-right]="meta(header.column.id).align === 'right'"
                    [style.width.px]="header.getSize()"
                  >
                    @if (header.column.id === 'select') {
                      <input
                        type="checkbox"
                        class="accent-primary size-4 align-middle"
                        aria-label="Selecionar todos desta página"
                        [checked]="allSelected()"
                        [indeterminate]="someSelected()"
                        (change)="store.toggleAll()"
                      />
                    } @else if (header.column.id === 'acoes') {
                      <span class="sr-only">Ações</span>
                    } @else {
                      <span class="block truncate">{{ meta(header.column.id).label }}</span>
                    }
                    @if (header.column.getCanResize()) {
                      <span
                        class="hover:bg-primary/40 absolute top-0 right-0 h-full w-1.5 cursor-col-resize touch-none"
                        [class.bg-primary]="header.column.getIsResizing()"
                        (mousedown)="header.getResizeHandler()($event)"
                        (touchstart)="header.getResizeHandler()($event)"
                        (dblclick)="header.column.resetSize()"
                        aria-hidden="true"
                      ></span>
                    }
                  </th>
                }
              </tr>
            }
          </thead>
          <tbody>
            @if (loading()) {
              @for (i of skeletonRows; track i) {
                <tr class="border-b">
                  @for (col of table.getVisibleLeafColumns(); track col.id) {
                    <td class="px-3 py-3"><hlm-skeleton class="h-4 w-full" /></td>
                  }
                </tr>
              }
            }
            @for (r of rows(); track r.leadId) {
              <tr
                class="hover:bg-muted/50 group cursor-pointer border-b last:border-b-0"
                [attr.data-lead]="r.leadId"
                [class.bg-muted]="store.selection().has(r.leadId)"
                [class.row-flash]="store.fresh().has(r.leadId)"
                [attr.aria-selected]="store.selection().has(r.leadId)"
                (click)="open.emit(r)"
              >
                @for (col of table.getVisibleLeafColumns(); track col.id) {
                  <td
                    class="h-11 overflow-hidden px-3 py-1.5 align-middle"
                    [class.text-right]="meta(col.id).align === 'right'"
                    [style.width.px]="col.getSize()"
                  >
                    @switch (col.id) {
                      @case ('select') {
                        <input
                          type="checkbox"
                          class="accent-primary size-4 align-middle"
                          [attr.aria-label]="'Selecionar ' + name(r)"
                          [checked]="store.selection().has(r.leadId)"
                          (click)="select($event, r)"
                        />
                      }
                      @case ('data') {
                        <span class="tabular block truncate" [hlmTooltip]="wallFull(r.data) + ' · ' + ago(r)">{{ wall(r.data) }}</span>
                      }
                      @case ('status') {
                        <app-status-badge [event]="r.event" />
                      }
                      @case ('doador') {
                        <span class="block truncate font-medium">{{ name(r) }}</span>
                        @if (r.email) {
                          <span class="text-muted-foreground block truncate text-xs">{{ r.email }}</span>
                        }
                      }
                      @case ('telefone') {
                        @if (store.canConfirmPayments()) {
                          <app-inline-edit
                            kind="phone"
                            label="telefone"
                            [value]="r.phone"
                            [display]="phone(r)"
                            [locked]="sent(r)"
                            (editingChange)="store.editing.set($event ? r.leadId : null)"
                            (save)="edit.emit({ record: r, field: 'phone', value: $event })"
                          />
                        } @else {
                          <span class="tabular block truncate">{{ phone(r) || '—' }}</span>
                        }
                      }
                      @case ('valor') {
                        @if (store.canConfirmPayments()) {
                          <app-inline-edit
                            kind="amount"
                            label="valor"
                            [value]="r.amount"
                            [display]="money(r)"
                            [locked]="sent(r)"
                            (editingChange)="store.editing.set($event ? r.leadId : null)"
                            (save)="edit.emit({ record: r, field: 'amount', value: $event })"
                          />
                        } @else {
                          <span class="tabular inline-flex items-center justify-end gap-1.5">
                            @if (r.feeCovered) {
                              <span class="bg-muted text-muted-foreground rounded px-1 text-[10px]" [hlmTooltip]="'Doador cobriu a taxa de R$ 4,99'">+taxa</span>
                            }
                            {{ money(r) }}
                          </span>
                        }
                      }
                      @case ('meio') {
                        <span class="block truncate" [hlmTooltip]="r.gateway ?? ''">{{ gateway(r) }}</span>
                      }
                      @case ('campanha') {
                        <span class="block truncate" [hlmTooltip]="r.utmCampaign ?? ''">{{ campaign(r) || '—' }}</span>
                      }
                      @case ('pagina') {
                        <span class="text-muted-foreground block truncate">{{ page(r) || '—' }}</span>
                      }
                      @case ('jornada') {
                        <span class="text-muted-foreground block truncate">{{ journey(r) || '—' }}</span>
                      }
                      @case ('envios') {
                        <app-send-status [record]="r" />
                      }
                      @case ('leadId') {
                        <span class="inline-flex max-w-full items-center gap-1">
                          <span class="truncate font-mono text-xs">{{ r.leadId }}</span>
                          <app-copy-button [value]="r.leadId" label="ID do lead" />
                        </span>
                      }
                      @case ('pageUrl') {
                        @if (r.pageUrl) {
                          <a class="text-primary inline-flex max-w-full items-center gap-1 underline-offset-2 hover:underline" [href]="r.pageUrl" target="_blank" rel="noopener" (click)="$event.stopPropagation()">
                            <span class="truncate">{{ r.pageUrl }}</span>
                          </a>
                        } @else {
                          <span class="text-muted-foreground">—</span>
                        }
                      }
                      @case ('acoes') {
                        <div class="flex items-center justify-end gap-1">
                          @if (store.canConfirmPayments() && !confirmed(r)) {
                            <button hlmBtn size="xs" variant="outline" type="button" (click)="act($event, 'mark-paid', r)">Marcar pago</button>
                          } @else if (store.canConfirmPayments() && confirmed(r) && !fullySent(r)) {
                            <button hlmBtn size="xs" type="button" (click)="act($event, 'dispatch', r)">
                              <ng-icon name="lucideSend" /> Enviar
                            </button>
                          } @else if (store.canConfirmPayments() && fullySent(r)) {
                            <span class="text-status-good-text inline-flex items-center gap-1 text-xs"><ng-icon name="lucideCircleCheck" />Enviado</span>
                          }
                          <ng-icon name="lucideChevronRight" class="text-muted-foreground opacity-0 group-hover:opacity-100" aria-hidden="true" />
                        </div>
                      }
                      @default {
                        <span class="block truncate" [class.font-mono]="meta(col.id).mono" [class.text-xs]="meta(col.id).mono" [title]="text(col.id, r)">
                          {{ text(col.id, r) }}
                        </span>
                      }
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- Celular: lista de cards -->
    <ul class="flex flex-col gap-2 md:hidden" aria-label="Doações">
      @if (loading()) {
        @for (i of [1, 2, 3, 4]; track i) {
          <li class="rounded-lg border p-3"><hlm-skeleton class="h-10 w-full" /></li>
        }
      }
      @for (r of rows(); track r.leadId) {
        <li>
          <div
            class="bg-card flex w-full items-start gap-3 rounded-lg border p-3 text-start"
            [class.row-flash]="store.fresh().has(r.leadId)"
          >
            <input
              type="checkbox"
              class="accent-primary mt-1 size-4"
              [attr.aria-label]="'Selecionar ' + name(r)"
              [checked]="store.selection().has(r.leadId)"
              (click)="select($event, r)"
            />
            <button type="button" class="min-w-0 flex-1 text-start" (click)="open.emit(r)">
              <span class="flex items-center gap-2">
                <span class="min-w-0 flex-1 truncate font-medium">{{ name(r) }}</span>
                <span class="tabular font-medium">{{ money(r) }}</span>
              </span>
              <span class="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <app-status-badge [event]="r.event" />
                <span>{{ wall(r.data) }}</span>
                @if (campaign(r)) {
                  <span class="truncate">· {{ campaign(r) }}</span>
                }
              </span>
            </button>
          </div>
        </li>
      }
    </ul>
  `,
})
export class RecordsTable {
  protected readonly store = inject(RecordsStore);
  private readonly live = inject(LiveService);
  readonly open = output<IshLunaRecord>();
  readonly action = output<RowAction>();
  readonly edit = output<{ record: IshLunaRecord; field: 'amount' | 'phone'; value: string }>();

  protected readonly skeletonRows = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly rows = this.store.rows;
  protected readonly loading = computed(() => this.store.records.status() === 'loading');

  private readonly visibility = computed(() => {
    const visible = new Set(this.store.columns().visible);
    return Object.fromEntries(COLUMNS.map((c) => [c.id, c.fixed || visible.has(c.id)]));
  });
  private readonly order = computed(() => ['select', ...this.store.columns().order, 'acoes']);

  protected readonly table = injectTable(() => ({
    features,
    columns: columnDefs,
    data: this.rows(),
    getRowId: (r: IshLunaRecord) => r.leadId,
    columnResizeMode: 'onChange' as const,
    state: {
      columnVisibility: this.visibility(),
      columnOrder: this.order(),
      columnSizing: { ...this.store.columns().sizes, acoes: this.store.canConfirmPayments() ? 132 : 44 },
    },
    onColumnSizingChange: (updater: unknown) => {
      const cur = this.store.columns().sizes;
      const next = typeof updater === 'function' ? (updater as (s: Record<string, number>) => Record<string, number>)(cur) : updater;
      this.store.setSizes(next as Record<string, number>);
    },
  }));

  protected readonly allSelected = computed(() => {
    const ids = this.rows().map((r) => r.leadId);
    return ids.length > 0 && ids.every((id) => this.store.selection().has(id));
  });
  protected readonly someSelected = computed(() => !this.allSelected() && this.rows().some((r) => this.store.selection().has(r.leadId)));

  protected meta(id: string): RecordColumn {
    return COLUMN_BY_ID.get(id)!;
  }

  protected select(event: MouseEvent, r: IshLunaRecord): void {
    event.stopPropagation();
    this.store.toggle(r.leadId, event.shiftKey);
  }

  protected act(event: Event, kind: RowAction['kind'], record: IshLunaRecord): void {
    event.stopPropagation();
    this.action.emit({ kind, record });
  }

  protected text(id: string, r: IshLunaRecord): string {
    return this.meta(id).text?.(r) ?? '—';
  }

  protected name = donorName;
  protected wall = (v: string | null) => formatWall(v, 'compact');
  protected wallFull = (v: string | null) => formatWall(v, 'datetime');
  protected ago = (r: IshLunaRecord) => relativeFromWall(r.data, this.live.now());
  protected phone = (r: IshLunaRecord) => maskPhone(r.phone);
  protected money = moneyOf;
  protected gateway = (r: IshLunaRecord) => gatewayLabel(r.gateway);
  protected campaign = (r: IshLunaRecord) => campaignLabel(r.utmCampaign);
  protected page = pageLabel;
  protected journey = journeyLabel;
  protected sent = isSent;
  protected confirmed = isConfirmedPaid;
  protected fullySent = isSent;
}
