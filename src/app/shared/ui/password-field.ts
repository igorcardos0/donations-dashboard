import { Component, ElementRef, computed, input, model, output, signal, viewChild } from '@angular/core';
import type { FormValueControl, ValidationError } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEye, lucideEyeOff, lucideWandSparkles } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { generateStrongPassword, passwordIssues, passwordScore, passwordStrengthLabel } from '@domain/password-rules';

let seq = 0;

/**
 * Senha com mostrar/ocultar, gerador (já copia) e medidor de força.
 * Controle do Signal Forms: use com `[formField]`.
 */
@Component({
  selector: 'app-password-field',
  imports: [HlmButton, HlmInput, NgIcon],
  providers: [provideIcons({ lucideEye, lucideEyeOff, lucideWandSparkles })],
  host: { class: 'flex min-w-0 flex-col gap-1.5' },
  template: `
    <label class="text-sm leading-none font-medium" [attr.for]="id">{{ label() }}</label>
    <div class="flex gap-2">
      <div class="relative min-w-0 flex-1">
        <input
          #input
          hlmInput
          class="w-full pe-9 font-mono"
          [id]="id"
          [type]="visible() ? 'text' : 'password'"
          [attr.autocomplete]="autocomplete()"
          spellcheck="false"
          [value]="value()"
          [disabled]="disabled()"
          [attr.aria-invalid]="showError() || null"
          [attr.aria-describedby]="describedBy()"
          (input)="value.set($any($event.target).value)"
          (blur)="touch.emit()"
        />
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-md outline-none focus-visible:ring-2"
          [attr.aria-label]="visible() ? 'Ocultar senha' : 'Mostrar senha'"
          [attr.aria-pressed]="visible()"
          (click)="visible.set(!visible())"
        >
          <ng-icon [name]="visible() ? 'lucideEyeOff' : 'lucideEye'" />
        </button>
      </div>
      @if (generator()) {
        <button hlmBtn variant="outline" type="button" [disabled]="disabled()" (click)="generate()">
          <ng-icon name="lucideWandSparkles" /> Gerar
        </button>
      }
    </div>
    @if (meter() && value()) {
      <div class="flex items-center gap-2" [id]="id + '-meter'">
        <div class="flex flex-1 gap-1" aria-hidden="true">
          @for (i of [1, 2, 3, 4, 5]; track i) {
            <span class="h-1 flex-1 rounded-full" [class]="i <= score() ? scoreColor() : 'bg-muted'"></span>
          }
        </div>
        <span class="text-muted-foreground w-12 text-right text-xs">{{ strength() }}</span>
      </div>
      @if (issues().length) {
        <ul class="text-muted-foreground list-inside list-disc text-xs">
          @for (i of issues(); track i) {
            <li>{{ i }}</li>
          }
        </ul>
      }
    }
    @if (showError()) {
      <p [id]="id + '-error'" class="text-destructive text-xs" role="alert">{{ errors()[0].message }}</p>
    }
  `,
})
export class PasswordField implements FormValueControl<string> {
  readonly value = model('');
  readonly label = input('Senha');
  readonly autocomplete = input('new-password');
  readonly generator = input(true);
  readonly meter = input(true);
  readonly disabled = input(false);
  readonly touched = input(false);
  readonly errors = input<readonly ValidationError[]>([]);
  readonly touch = output<void>();

  protected readonly id = `pwd-${++seq}`;
  protected readonly visible = signal(false);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  protected readonly score = computed(() => passwordScore(this.value()));
  protected readonly strength = computed(() => passwordStrengthLabel(this.score()));
  protected readonly issues = computed(() => passwordIssues(this.value()));
  protected readonly scoreColor = computed(() =>
    this.score() <= 2 ? 'bg-status-critical' : this.score() === 3 ? 'bg-status-warning' : 'bg-status-good',
  );
  protected readonly showError = computed(() => this.touched() && this.errors().length > 0 && !!this.errors()[0].message);
  protected readonly describedBy = computed(() => [this.showError() ? `${this.id}-error` : null, this.meter() && this.value() ? `${this.id}-meter` : null].filter(Boolean).join(' ') || null);

  focus(options?: FocusOptions): void {
    this.input().nativeElement.focus(options);
  }

  protected async generate(): Promise<void> {
    const pwd = generateStrongPassword();
    this.value.set(pwd);
    this.visible.set(true);
    try {
      await navigator.clipboard.writeText(pwd);
      toast.success('Senha gerada e copiada');
    } catch {
      toast.success('Senha gerada');
    }
  }
}
