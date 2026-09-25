import { Component, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';

@Component({
  selector: 'app-copy-button',
  imports: [NgIcon, HlmButton],
  providers: [provideIcons({ lucideCopy, lucideCheck })],
  template: `
    <button hlmBtn type="button" variant="ghost" size="icon-xs" [attr.aria-label]="'Copiar ' + label()" (click)="copy($event)">
      <ng-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" />
    </button>
  `,
})
export class CopyButton {
  readonly value = input.required<string>();
  readonly label = input('valor');
  protected readonly copied = signal(false);

  async copy(event: Event): Promise<void> {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(this.value());
      this.copied.set(true);
      toast.success(`${this.label().charAt(0).toUpperCase()}${this.label().slice(1)} copiado`);
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      toast.error('Não foi possível copiar.');
    }
  }
}
