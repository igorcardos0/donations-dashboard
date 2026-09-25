import { Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideChevronDown, lucideLoaderCircle, lucideSearch } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

/**
 * Seleção múltipla com busca. As opções vêm das facetas do backend (já filtradas
 * pelos OUTROS filtros); o valor selecionado nunca some da lista (regra
 * `withSelected` do painel antigo), para o filtro ativo nunca ficar escondido.
 */
@Component({
  selector: 'app-multi-select',
  imports: [HlmButton, HlmPopoverImports, NgIcon],
  providers: [provideIcons({ lucideChevronDown, lucideCheck, lucideSearch, lucideLoaderCircle })],
  template: `
    <hlm-popover align="start" [state]="open() ? 'open' : 'closed'" (stateChanged)="onState($event)">
      <button
        hlmBtn
        hlmPopoverTrigger
        variant="outline"
        type="button"
        class="w-full justify-between font-normal"
        [attr.aria-label]="label() + ': ' + summary()"
        [disabled]="disabled()"
      >
        <span class="truncate" [class.text-muted-foreground]="!value().length">{{ summary() }}</span>
        <ng-icon name="lucideChevronDown" class="text-muted-foreground shrink-0" />
      </button>
      <hlm-popover-content *hlmPopoverPortal="let ctx" class="w-[min(22rem,calc(100vw-2rem))] p-0">
        @if (searchable()) {
          <div class="flex items-center gap-2 border-b px-3">
            <ng-icon name="lucideSearch" class="text-muted-foreground" />
            <input
              class="placeholder:text-muted-foreground h-9 flex-1 bg-transparent text-sm outline-none"
              placeholder="Buscar…"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
              [attr.aria-label]="'Buscar em ' + label()"
            />
          </div>
        }
        <!-- Estado fora do listbox: um listbox sem nenhuma option quebra o axe e o leitor de tela lê "lista vazia". -->
        @if (loading()) {
          <p class="text-muted-foreground flex items-center gap-2 px-3 py-3 text-sm" role="status">
            <ng-icon name="lucideLoaderCircle" class="animate-spin" /> Carregando opções…
          </p>
        } @else if (!visible().length) {
          <p class="text-muted-foreground px-3 py-3 text-sm" role="status">Nenhuma opção.</p>
        } @else {
        <div class="max-h-72 overflow-y-auto p-1" role="listbox" [attr.aria-label]="label()" aria-multiselectable="true">
          @for (opt of visible(); track opt.value) {
            <button
              type="button"
              role="option"
              [attr.aria-selected]="isSelected(opt.value)"
              class="hover:bg-muted focus-visible:bg-muted focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-foreground/50 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm outline-none"
              (click)="toggle(opt.value)"
            >
              <span
                class="border-input flex size-4 shrink-0 items-center justify-center rounded border"
                [class.bg-primary]="isSelected(opt.value)"
                [class.border-primary]="isSelected(opt.value)"
                [class.text-primary-foreground]="isSelected(opt.value)"
              >
                @if (isSelected(opt.value)) {
                  <ng-icon name="lucideCheck" class="text-[12px]" />
                }
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate">{{ opt.label }}</span>
                @if (opt.hint) {
                  <span class="text-muted-foreground block truncate text-xs">{{ opt.hint }}</span>
                }
              </span>
            </button>
          }
        </div>
        }
        @if (value().length) {
          <div class="flex justify-end border-t p-1">
            <button hlmBtn variant="ghost" size="sm" type="button" (click)="changed.emit([])">Limpar seleção</button>
          </div>
        }
      </hlm-popover-content>
    </hlm-popover>
  `,
})
export class MultiSelect {
  readonly label = input.required<string>();
  readonly options = input<Option[]>([]);
  readonly value = input<string[]>([]);
  readonly placeholder = input('Todos');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly searchable = input(true);
  readonly changed = output<string[]>();
  /** Emitido ao abrir (ex.: carregar faceta sob demanda). */
  readonly opened = output<void>();

  protected readonly open = signal(false);
  protected readonly query = signal('');

  /** Opções + selecionados ausentes da faceta atual. */
  private readonly all = computed(() => {
    const opts = this.options();
    const known = new Set(opts.map((o) => o.value));
    const missing = this.value()
      .filter((v) => !known.has(v))
      .map((v) => ({ value: v, label: v, hint: 'sem registros com os filtros atuais' }));
    return [...opts, ...missing];
  });

  protected readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.all().filter((o) => o.label.toLowerCase().includes(q)) : this.all();
  });

  protected readonly summary = computed(() => {
    const v = this.value();
    if (!v.length) return this.placeholder();
    const labels = v.map((x) => this.all().find((o) => o.value === x)?.label ?? x);
    return labels.length > 1 ? `${labels[0]} +${labels.length - 1}` : labels[0];
  });

  protected isSelected(v: string): boolean {
    return this.value().includes(v);
  }

  protected toggle(v: string): void {
    const cur = this.value();
    this.changed.emit(cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
  }

  protected onState(state: string): void {
    const opening = state === 'open';
    this.open.set(opening);
    if (opening) {
      this.query.set('');
      this.opened.emit();
    }
  }
}
