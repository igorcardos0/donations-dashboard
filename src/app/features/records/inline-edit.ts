import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock, lucidePencil } from '@ng-icons/lucide';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import { amountToInput } from '@domain/amount';
import { maskPhone } from '@domain/phone';

/**
 * Célula editável (valor/telefone) da conferência manual. Enter salva, Esc
 * desfaz, sair do campo salva. Depois de enviado à Utmify/Meta, fica travada.
 */
@Component({
  selector: 'app-inline-edit',
  imports: [NgIcon, HlmTooltip],
  providers: [provideIcons({ lucidePencil, lucideLock })],
  host: { class: 'block' },
  template: `
    @if (editing()) {
      <input
        #field
        class="border-input bg-background focus-visible:ring-ring/50 h-7 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
        [class.text-right]="kind() === 'amount'"
        [attr.inputmode]="kind() === 'amount' ? 'decimal' : 'tel'"
        [attr.aria-label]="label()"
        [value]="draft()"
        (input)="onInput($any($event.target).value)"
        (keydown.enter)="commit()"
        (keydown.escape)="cancel()"
        (blur)="commit()"
        (click)="$event.stopPropagation()"
      />
    } @else if (locked()) {
      <span class="text-muted-foreground inline-flex w-full items-center gap-1" [class.justify-end]="kind() === 'amount'" [hlmTooltip]="'Já enviado para Utmify/Meta — não é possível alterar.'">
        <ng-icon name="lucideLock" class="text-[12px]" />
        <span class="text-foreground truncate">{{ display() }}</span>
      </span>
    } @else {
      <button
        type="button"
        class="group hover:border-input focus-visible:ring-ring/50 inline-flex h-7 w-full items-center gap-1 rounded-md border border-transparent px-2 text-sm outline-none focus-visible:ring-2"
        [class.justify-end]="kind() === 'amount'"
        [attr.aria-label]="'Editar ' + label()"
        (click)="start($event)"
      >
        <span class="truncate" [class.text-muted-foreground]="!value()">{{ display() || 'adicionar' }}</span>
        <ng-icon name="lucidePencil" class="text-muted-foreground shrink-0 text-[12px] opacity-0 group-hover:opacity-100" />
      </button>
    }
  `,
})
export class InlineEdit {
  readonly value = input<string | null>(null);
  readonly display = input<string>('');
  readonly kind = input<'amount' | 'phone'>('amount');
  readonly label = input('valor');
  readonly locked = input(false);
  readonly save = output<string>();
  readonly editingChange = output<boolean>();

  protected readonly editing = signal(false);
  protected readonly draft = signal('');
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private done = false;

  protected readonly initial = computed(() =>
    this.kind() === 'amount' ? amountToInput(this.value()) : maskPhone(this.value()),
  );

  protected start(event: Event): void {
    event.stopPropagation();
    this.draft.set(this.initial());
    this.done = false;
    this.editing.set(true);
    this.editingChange.emit(true);
    setTimeout(() => this.field()?.nativeElement.select());
  }

  protected onInput(v: string): void {
    this.draft.set(this.kind() === 'phone' ? maskPhone(v) : v);
    if (this.kind() === 'phone' && this.field()) this.field()!.nativeElement.value = this.draft();
  }

  protected commit(): void {
    if (this.done) return;
    this.done = true;
    this.editing.set(false);
    this.editingChange.emit(false);
    if (this.draft() !== this.initial()) this.save.emit(this.draft());
  }

  protected cancel(): void {
    this.done = true;
    this.editing.set(false);
    this.editingChange.emit(false);
  }
}
