import { Component, computed, inject, signal } from '@angular/core';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import type { IshLunaRecord } from '@core/models';
import { amountToInput, parseAmount } from '@domain/amount';
import { maskPhone, phoneDigits } from '@domain/phone';
import { donorName } from '@domain/record-rules';

export interface MarkPaidResult {
  amount: number;
  phone: string | null;
}

/** "Marcar como pago": valor (pt-BR) e telefone opcional. Ao salvar, o envio é disparado. */
@Component({
  selector: 'app-mark-paid-dialog',
  imports: [HlmButton, HlmInput, HlmLabel],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Marcar como pago</h2>
      <p class="text-muted-foreground mt-1 text-sm">
        {{ name }} · ID <span class="font-mono text-xs">{{ ctx.record.leadId }}</span>. Ao salvar, a doação é enviada para a Utmify e
        a Meta.
      </p>
    </div>
    <form class="flex flex-col gap-3" (submit)="submit($event)">
      <div class="flex flex-col gap-1.5">
        <label hlmLabel for="mp-amount">Valor pago (R$)</label>
        <input hlmInput id="mp-amount" inputmode="decimal" autocomplete="off" placeholder="50,00" [value]="amount()" (input)="amount.set($any($event.target).value)" [attr.aria-invalid]="!!error() || null" />
        @if (error()) {
          <p class="text-destructive text-xs" role="alert">{{ error() }}</p>
        }
      </div>
      <div class="flex flex-col gap-1.5">
        <label hlmLabel for="mp-phone">Telefone (opcional)</label>
        <input hlmInput id="mp-phone" inputmode="tel" autocomplete="off" placeholder="(11) 98765-4321" [value]="phone()" (input)="onPhone($event)" />
      </div>
      <div class="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(undefined)">Cancelar</button>
        <button hlmBtn type="submit">Salvar e enviar</button>
      </div>
    </form>
  `,
})
export class MarkPaidDialog {
  protected readonly ref = inject<BrnDialogRef<MarkPaidResult | undefined>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ record: IshLunaRecord }>();
  protected readonly name = donorName(this.ctx.record);
  protected readonly amount = signal(amountToInput(this.ctx.record.amount));
  protected readonly phone = signal(maskPhone(this.ctx.record.phone));
  protected readonly error = signal<string | null>(null);
  protected readonly parsed = computed(() => parseAmount(this.amount()));

  protected onPhone(e: Event): void {
    const el = e.target as HTMLInputElement;
    this.phone.set(maskPhone(el.value));
    el.value = this.phone();
  }

  protected submit(e: Event): void {
    e.preventDefault();
    const value = this.parsed();
    if (value == null || value <= 0) {
      this.error.set('Informe um valor maior que zero (ex.: 50,00).');
      return;
    }
    this.ref.close({ amount: value, phone: phoneDigits(this.phone()) || null });
  }
}
