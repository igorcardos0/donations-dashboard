import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck } from '@ng-icons/lucide';
import type { IshLunaRecord } from '@core/models';
import { LiveService } from '@core/realtime/live.service';
import { relativeFromWall } from '@domain/dates';
import { formatMoney } from '@domain/money';
import { donorShortName, gatewayLabel } from '@domain/record-rules';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';

/** Últimas doações, ao vivo. Itens novos piscam uma vez e são anunciados ao leitor de tela. */
@Component({
  selector: 'app-recent-activity',
  imports: [NgIcon, HlmSkeleton],
  providers: [provideIcons({ lucideCircleCheck })],
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div class="flex items-center gap-2">
      <h2 class="flex-1 text-sm font-medium">Últimas doações</h2>
      <span class="text-muted-foreground text-xs">ao vivo</span>
    </div>
    <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
    @if (records() === undefined) {
      @for (i of [1, 2, 3, 4, 5]; track i) {
        <div class="flex items-center gap-3"><hlm-skeleton class="size-8 rounded-full" /><hlm-skeleton class="h-4 flex-1" /></div>
      }
    } @else if (!records()!.length) {
      <p class="text-muted-foreground py-6 text-center text-sm">Nenhuma doação paga no período ainda.</p>
    } @else {
      <ul class="-mx-2 flex flex-col">
        @for (r of records(); track r.leadId) {
          <li>
            <button
              type="button"
              class="hover:bg-muted/60 focus-visible:bg-muted/60 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-start outline-none"
              [class.row-flash]="fresh().has(r.leadId)"
              (click)="openRecord.emit(r)"
            >
              <span class="bg-status-good/12 text-status-good-text flex size-8 shrink-0 items-center justify-center rounded-full">
                <ng-icon name="lucideCircleCheck" />
              </span>
              <span class="min-w-0 flex-1">
                <!-- Em coluna estreita quem cede é o nome: o valor aparece sempre inteiro. -->
                <span class="flex min-w-0 items-baseline gap-1 text-sm">
                  <strong class="min-w-0 truncate font-medium">{{ name(r) }}</strong>
                  <span class="shrink-0">doou <strong class="tabular font-medium">{{ money(r) }}</strong></span>
                </span>
                <span class="text-muted-foreground block truncate text-xs">{{ gateway(r) }} · {{ ago(r) }}</span>
              </span>
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class RecentActivity {
  readonly records = input<IshLunaRecord[] | undefined>(undefined);
  readonly openRecord = output<IshLunaRecord>();
  private readonly live = inject(LiveService);

  protected readonly fresh = signal<Set<string>>(new Set());
  protected readonly announcement = signal('');
  private seen: Set<string> | null = null;

  constructor() {
    effect(() => {
      const list = this.records();
      if (!list) return;
      untracked(() => {
        const ids = new Set(list.map((r) => r.leadId));
        if (this.seen) {
          const added = list.filter((r) => !this.seen!.has(r.leadId));
          this.fresh.set(new Set(added.map((r) => r.leadId)));
          if (added.length) {
            const first = added[0];
            this.announcement.set(
              added.length === 1 ? `Nova doação: ${this.name(first)}, ${this.money(first)}` : `${added.length} novas doações`,
            );
          }
        }
        this.seen = ids;
      });
    });
  }

  protected readonly now = computed(() => this.live.now());
  protected name = donorShortName;
  protected money = (r: IshLunaRecord) => formatMoney(Number(r.amount ?? 0), r.currency);
  protected gateway = (r: IshLunaRecord) => gatewayLabel(r.gateway);
  protected ago = (r: IshLunaRecord) => relativeFromWall(r.paidAt ?? r.data, this.now());
}
