import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCircleDashed, lucideCircleMinus } from '@ng-icons/lucide';

/** Status do registro: sempre ícone + texto. */
@Component({
  selector: 'app-status-badge',
  imports: [NgIcon],
  providers: [provideIcons({ lucideCircleCheck, lucideCircleDashed, lucideCircleMinus })],
  host: { class: 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', '[class]': 'tone()' },
  template: `<ng-icon [name]="icon()" class="text-[13px]" />{{ label() }}`,
})
export class StatusBadge {
  readonly event = input.required<string>();
  protected readonly label = computed(() =>
    this.event() === 'paid' ? 'Pago' : this.event() === 'initiate_checkout' ? 'Pendente' : this.event(),
  );
  protected readonly icon = computed(() =>
    this.event() === 'paid' ? 'lucideCircleCheck' : this.event() === 'initiate_checkout' ? 'lucideCircleDashed' : 'lucideCircleMinus',
  );
  protected readonly tone = computed(() =>
    this.event() === 'paid'
      ? 'bg-status-good/12 text-status-good-text'
      : 'bg-muted text-muted-foreground',
  );
}
