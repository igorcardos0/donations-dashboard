import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleAlert } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';

/**
 * Barra de salvar da seção: fica presa ao rodapé enquanto houver alterações.
 * Sem alterações, mostra só o botão desabilitado (o lugar do botão não muda).
 */
@Component({
  selector: 'app-save-bar',
  imports: [HlmButton, HlmSpinner, NgIcon],
  providers: [provideIcons({ lucideCircleAlert })],
  host: {
    // pb: no iPhone, a barra fica acima da barra de gestos.
    class: 'sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-1 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur',
  },
  template: `
    @if (dirty()) {
      <p class="text-muted-foreground me-auto flex items-center gap-1.5 text-sm" role="status">
        <ng-icon name="lucideCircleAlert" class="text-status-warning" aria-hidden="true" /> Alterações não salvas
      </p>
      <button hlmBtn variant="ghost" type="button" [disabled]="saving()" (click)="discard.emit()">Descartar</button>
    }
    <button hlmBtn type="submit" [attr.form]="formId()" [disabled]="!dirty() || saving()">
      @if (saving()) {
        <hlm-spinner class="size-4" aria-hidden="true" />
      }
      {{ label() }}
    </button>
  `,
})
export class SaveBar {
  readonly dirty = input.required<boolean>();
  readonly saving = input(false);
  readonly label = input('Salvar alterações');
  /** id do <form> quando a barra fica fora dele. */
  readonly formId = input<string | null>(null);
  readonly discard = output<void>();
}
