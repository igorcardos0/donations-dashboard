import { Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendar, lucideCheck, lucideChevronDown, lucideGlobe } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { PERIOD_OPTIONS, type PeriodKey, dashboardWindow, periodRange } from '@domain/periods';
import type { DayTz } from '@domain/records-filters';
import { dashboardTzLabel } from '@domain/timezones';

export interface PeriodValue {
  period: PeriodKey;
  from: string | null;
  to: string | null;
  dayTz: DayTz;
}

/**
 * Seletor de período. Presets no fuso de SP; "Personalizado" com duas datas.
 * Quando o projeto usa outro fuso na Utmify, oferece "Dia no fuso da Utmify"
 * (janela de horas deslocada para os números baterem com o dashboard dela).
 */
@Component({
  selector: 'app-period-picker',
  imports: [HlmButton, HlmInput, HlmPopoverImports, HlmSwitch, NgIcon],
  providers: [provideIcons({ lucideCalendar, lucideCheck, lucideChevronDown, lucideGlobe })],
  template: `
    <hlm-popover align="end" [state]="open() ? 'open' : 'closed'" (stateChanged)="onState($event)">
      <button hlmBtn hlmPopoverTrigger variant="outline" class="gap-2" [attr.aria-label]="'Período: ' + label()">
        <ng-icon name="lucideCalendar" />
        <span>{{ label() }}</span>
        @if (utmifyActive()) {
          <span class="bg-muted text-muted-foreground rounded px-1 text-[10px] font-medium">{{ tzShort() }}</span>
        }
        <ng-icon name="lucideChevronDown" class="text-muted-foreground" />
      </button>
      <!-- Teto de altura: com o celular deitado a lista passava da tela (o popover não se reposiciona). -->
      <hlm-popover-content *hlmPopoverPortal="let ctx" class="max-h-[min(32rem,60dvh)] w-72 overflow-y-auto p-1">
        <div role="listbox" aria-label="Período" class="flex flex-col">
          @for (opt of options; track opt.value) {
            <button
              type="button"
              role="option"
              [attr.aria-selected]="value().period === opt.value"
              class="hover:bg-muted focus-visible:bg-muted focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-foreground/50 flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm outline-none"
              (click)="choose(opt.value)"
            >
              <span class="flex-1">{{ opt.label }}</span>
              @if (value().period === opt.value) {
                <ng-icon name="lucideCheck" class="font-bold" />
              }
            </button>
          }
        </div>
        @if (value().period === 'custom' || customOpen()) {
          <div class="mt-1 grid grid-cols-2 gap-2 border-t p-2">
            <label class="flex flex-col gap-1 text-xs">
              De
              <input hlmInput type="date" class="h-8" [value]="draftFrom()" [max]="draftTo() || null" (change)="draftFrom.set($any($event.target).value)" />
            </label>
            <label class="flex flex-col gap-1 text-xs">
              Até
              <input hlmInput type="date" class="h-8" [value]="draftTo()" [min]="draftFrom() || null" (change)="draftTo.set($any($event.target).value)" />
            </label>
            <button hlmBtn size="sm" class="col-span-2" type="button" [disabled]="!draftFrom() && !draftTo()" (click)="applyCustom()">
              Aplicar intervalo
            </button>
          </div>
        }
        @if (projectOffset() !== -3) {
          <div class="mt-1 flex items-start gap-3 border-t p-2">
            <ng-icon name="lucideGlobe" class="text-muted-foreground mt-0.5" />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium">Dia no fuso da Utmify</p>
              <p class="text-muted-foreground text-xs">
                Conta de anúncio em {{ tzLabel() }}. Com isso ligado, o "dia" vai de {{ windowHint() }} (horário de Brasília) e os
                números batem com o dashboard da Utmify.
              </p>
            </div>
            <hlm-switch [checked]="utmifyActive()" (checkedChange)="toggleTz(!!$event)" aria-label="Dia no fuso da Utmify" />
          </div>
        }
      </hlm-popover-content>
    </hlm-popover>
  `,
})
export class PeriodPicker {
  readonly value = input.required<PeriodValue>();
  /** Fuso do dashboard da Utmify do projeto (horas). */
  readonly projectOffset = input(-3);
  /** Presets permitidos (ex.: Análise usa 30 dias como padrão). */
  readonly exclude = input<PeriodKey[]>([]);
  readonly changed = output<PeriodValue>();

  protected readonly open = signal(false);
  protected readonly customOpen = signal(false);
  protected readonly draftFrom = signal('');
  protected readonly draftTo = signal('');

  protected get options() {
    return PERIOD_OPTIONS.filter((o) => !this.exclude().includes(o.value));
  }

  protected readonly utmifyActive = computed(() => {
    const v = this.value();
    return this.projectOffset() !== -3 && v.dayTz !== 'sp';
  });

  protected readonly label = computed(() => {
    const v = this.value();
    if (v.period === 'custom') {
      const fmt = (d: string | null) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '…');
      return `${fmt(v.from)} – ${fmt(v.to)}`;
    }
    return PERIOD_OPTIONS.find((o) => o.value === v.period)?.label ?? 'Período';
  });

  protected readonly tzLabel = computed(() => dashboardTzLabel(this.projectOffset()));
  protected readonly tzShort = computed(() => `GMT${this.projectOffset()}`);
  protected readonly windowHint = computed(() => {
    const w = dashboardWindow({ from: '2026-01-01', to: '2026-01-01' }, this.projectOffset());
    return `${w.from.slice(11, 16)} às ${w.to.slice(11, 16)}`;
  });

  protected onState(state: string): void {
    const opening = state === 'open';
    this.open.set(opening);
    if (opening) {
      const v = this.value();
      const range = periodRange(v.period, Date.now(), { from: v.from, to: v.to });
      this.draftFrom.set(v.from ?? range?.from ?? '');
      this.draftTo.set(v.to ?? range?.to ?? '');
      this.customOpen.set(v.period === 'custom');
    }
  }

  protected choose(period: PeriodKey): void {
    if (period === 'custom') {
      this.customOpen.set(true);
      return;
    }
    this.changed.emit({ ...this.value(), period, from: null, to: null });
    this.open.set(false);
  }

  protected applyCustom(): void {
    this.changed.emit({ ...this.value(), period: 'custom', from: this.draftFrom() || null, to: this.draftTo() || null });
    this.open.set(false);
  }

  protected toggleTz(on: boolean): void {
    this.changed.emit({ ...this.value(), dayTz: on ? 'utmify' : 'sp' });
  }
}
