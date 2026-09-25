import { Component, input } from '@angular/core';

/** Cabeçalho de página: título, descrição curta e ações à direita. */
@Component({
  selector: 'app-page-header',
  host: { class: 'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between' },
  template: `
    <div class="min-w-0">
      @if (eyebrow()) {
        <p class="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">{{ eyebrow() }}</p>
      }
      <h1 class="text-2xl font-semibold tracking-tight">{{ title() }}</h1>
      @if (description()) {
        <p class="text-muted-foreground mt-1 max-w-2xl text-sm">{{ description() }}</p>
      }
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <ng-content />
    </div>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly eyebrow = input<string | null>(null);
}
