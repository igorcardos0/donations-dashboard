import { Component, Service, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmInput } from '@spartan-ng/helm/input';
import { firstValueFrom } from 'rxjs';

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** Exige digitar este texto para confirmar (exclusões grandes). */
  typeToConfirm?: string | null;
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [HlmButton, HlmInput, NgIcon],
  providers: [provideIcons({ lucideTriangleAlert })],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div class="flex gap-3">
      @if (ctx.destructive) {
        <div class="bg-destructive/10 text-destructive flex size-9 shrink-0 items-center justify-center rounded-full">
          <ng-icon name="lucideTriangleAlert" />
        </div>
      }
      <div class="min-w-0">
        <h2 class="text-base font-semibold" id="confirm-title">{{ ctx.title }}</h2>
        <p class="text-muted-foreground mt-1 text-sm">{{ ctx.description }}</p>
      </div>
    </div>
    @if (ctx.typeToConfirm) {
      <label class="flex flex-col gap-1.5 text-sm">
        <span>Para confirmar, digite <strong class="font-mono">{{ ctx.typeToConfirm }}</strong></span>
        <input hlmInput autocomplete="off" [value]="typed()" (input)="typed.set($any($event.target).value)" />
      </label>
    }
    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <button hlmBtn variant="outline" type="button" (click)="ref.close(false)">{{ ctx.cancelLabel ?? 'Cancelar' }}</button>
      <button
        hlmBtn
        type="button"
        [variant]="ctx.destructive ? 'destructive' : 'default'"
        [disabled]="!canConfirm()"
        (click)="ref.close(true)"
      >
        {{ ctx.confirmLabel ?? 'Confirmar' }}
      </button>
    </div>
  `,
})
export class ConfirmDialog {
  protected readonly ref = inject<BrnDialogRef<boolean>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<ConfirmOptions>();
  protected readonly typed = signal('');
  protected readonly canConfirm = computed(() => !this.ctx.typeToConfirm || this.typed().trim() === this.ctx.typeToConfirm);
}

/** Substitui o window.confirm do painel antigo. */
@Service()
export class ConfirmService {
  private readonly dialog = inject(HlmDialogService);

  async ask(options: ConfirmOptions): Promise<boolean> {
    const ref = this.dialog.open<boolean, ConfirmOptions>(ConfirmDialog, {
      context: options,
      contentClass: 'sm:max-w-md',
      showCloseButton: false,
      role: 'alertdialog',
    });
    return (await firstValueFrom(ref.closed$)) === true;
  }
}
