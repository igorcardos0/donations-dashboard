import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import type { FilterChip } from '@domain/records-filters';

/** Chips dos filtros ativos, removíveis. Chips "travados" vêm da visão. */
@Component({
  selector: 'app-filter-chips',
  imports: [NgIcon, HlmButton],
  providers: [provideIcons({ lucideX })],
  host: { class: 'flex flex-wrap items-center gap-1.5' },
  template: `
    @for (chip of locked(); track chip) {
      <span class="bg-muted text-muted-foreground inline-flex h-7 items-center rounded-full px-2.5 text-xs">{{ chip }}</span>
    }
    @for (chip of chips(); track chip.id) {
      <span class="bg-secondary text-secondary-foreground inline-flex h-7 items-center gap-1 rounded-full ps-2.5 pe-1 text-xs">
        <span class="text-muted-foreground">{{ chip.label }}:</span>
        <span class="max-w-[14rem] truncate font-medium">{{ chip.value }}</span>
        <button
          type="button"
          class="hover:bg-background/60 focus-visible:ring-ring/50 rounded-full p-0.5 outline-none focus-visible:ring-2"
          [attr.aria-label]="'Remover filtro ' + chip.label"
          (click)="remove.emit(chip)"
        >
          <ng-icon name="lucideX" class="text-[12px]" />
        </button>
      </span>
    }
    @if (chips().length > 1) {
      <button hlmBtn variant="link" size="xs" type="button" class="text-muted-foreground" (click)="clearAll.emit()">Limpar filtros</button>
    }
  `,
})
export class FilterChips {
  readonly chips = input<FilterChip[]>([]);
  readonly locked = input<string[]>([]);
  readonly remove = output<FilterChip>();
  readonly clearAll = output<void>();
}
