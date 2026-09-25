/** Peças de formulário compartilhadas (Signal Forms + visual do Spartan). */
import { Component, afterRenderEffect, computed, contentChild, input } from '@angular/core';
import { FormField } from '@angular/forms/signals';

/** Classes de um <select> nativo no visual do hlmInput. */
export const SELECT_CLASS =
  'border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 aria-invalid:border-destructive h-8 w-full min-w-0 rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50';

/** <select> de filtro, na largura do conteúdo. */
export const SELECT_INLINE_CLASS = SELECT_CLASS.replace('w-full', 'w-auto max-w-64');

/** Classes de <textarea> no visual do hlmInput. */
export const TEXTAREA_CLASS =
  'border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 aria-invalid:border-destructive w-full min-w-0 rounded-lg border px-2.5 py-2 font-mono text-sm outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50';

let seq = 0;

/**
 * Campo de formulário: rótulo, controle projetado (com [formField]), dica e erro.
 * Liga sozinho `aria-describedby` e `aria-invalid` no controle.
 */
@Component({
  selector: 'app-field',
  host: { class: 'flex min-w-0 flex-col gap-1.5' },
  template: `
    <label class="text-sm leading-none font-medium" [attr.for]="controlId()">
      {{ label() }}
      @if (optional()) {
        <span class="text-muted-foreground font-normal">(opcional)</span>
      }
    </label>
    <ng-content />
    @if (showError()) {
      <p [id]="errorId" class="text-destructive text-xs" role="alert">{{ errorText() }}</p>
    }
    @if (hint()) {
      <p [id]="hintId" class="text-muted-foreground text-xs">{{ hint() }}</p>
    }
    <ng-content select="[fieldExtra]" />
  `,
})
export class Field {
  readonly label = input.required<string>();
  readonly hint = input<string | null>(null);
  readonly optional = input(false);
  /** id do controle quando ele não usa [formField] (ex.: campo só leitura). */
  readonly labelFor = input<string | null>(null);

  private readonly control = contentChild(FormField);
  private readonly uid = `fld-${++seq}`;
  protected readonly hintId = `${this.uid}-hint`;
  protected readonly errorId = `${this.uid}-error`;

  protected readonly controlId = computed(() => this.labelFor() ?? (this.control()?.element.id || null));
  private readonly errors = computed(() => this.control()?.state().errors() ?? []);
  protected readonly showError = computed(() => !!this.control()?.state().touched() && this.errors().length > 0);
  protected readonly errorText = computed(() => this.errors()[0]?.message ?? 'Valor inválido.');

  constructor() {
    afterRenderEffect(() => {
      const el = this.control()?.element;
      if (!el) return;
      const ids = [this.showError() ? this.errorId : null, this.hint() ? this.hintId : null].filter(Boolean).join(' ');
      if (ids) el.setAttribute('aria-describedby', ids);
      else el.removeAttribute('aria-describedby');
      if (this.showError()) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
    });
  }
}

/** Bloco de uma seção (título, descrição e conteúdo). */
@Component({
  selector: 'app-settings-card',
  host: { class: 'bg-card text-card-foreground ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1' },
  template: `
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-base font-semibold" [id]="headingId()">{{ title() }}</h2>
        @if (description()) {
          <p class="text-muted-foreground mt-0.5 text-sm">{{ description() }}</p>
        }
      </div>
      <ng-content select="[cardAction]" />
    </div>
    <ng-content />
  `,
})
export class SettingsCard {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly headingId = input<string | null>(null);
}

/** Linha com rótulo, descrição e um interruptor (projetado). */
@Component({
  selector: 'app-switch-row',
  host: { class: 'flex items-start justify-between gap-4' },
  template: `
    <div class="min-w-0">
      <p class="text-sm font-medium" [id]="labelId()">{{ label() }}</p>
      @if (description()) {
        <p class="text-muted-foreground text-xs" [id]="labelId() + '-desc'">{{ description() }}</p>
      }
    </div>
    <div class="shrink-0 pt-0.5"><ng-content /></div>
  `,
})
export class SwitchRow {
  readonly label = input.required<string>();
  readonly description = input<string | null>(null);
  /** Use o mesmo id em `aria-labelledby` do interruptor. */
  readonly labelId = input.required<string>();
}

export const FORM_UI = [Field, SettingsCard, SwitchRow] as const;
