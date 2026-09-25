import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCornerDownRight } from '@ng-icons/lucide';
import { type Resolved, sourceLabel } from '@domain/tracking';
import { FORM_UI } from '@shared/ui/form';

export { SELECT_CLASS, TEXTAREA_CLASS } from '@shared/ui/form';

/** "↳ herdado do Projeto: SOS Animal Help" — de onde vem o valor quando o campo está vazio. */
@Component({
  selector: 'app-inherited',
  imports: [NgIcon],
  providers: [provideIcons({ lucideCornerDownRight })],
  host: { class: 'text-muted-foreground flex min-w-0 items-center gap-1 text-xs' },
  template: `
    @if (resolved().source !== 'own') {
      <ng-icon name="lucideCornerDownRight" class="shrink-0" aria-hidden="true" />
      <span class="bg-muted rounded px-1.5 py-px font-medium whitespace-nowrap">{{ badge() }}</span>
      <span class="truncate" [title]="text()">{{ text() }}</span>
    }
  `,
})
export class Inherited {
  readonly resolved = input.required<Resolved>();
  /** Converte o valor (ex.: id do token → apelido). */
  readonly format = input<(v: string | number | null) => string>((v) => (v == null || v === '' ? '—' : String(v)));
  protected readonly badge = computed(() => {
    const label = sourceLabel(this.resolved().source);
    return label.charAt(0).toUpperCase() + label.slice(1);
  });
  protected readonly text = computed(() => this.format()(this.resolved().value));
}

export const SETTINGS_UI = [...FORM_UI, Inherited] as const;
