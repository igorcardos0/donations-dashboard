import { Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required, validate } from '@angular/forms/signals';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { firstValueFrom } from 'rxjs';
import type { UtmifyToken } from '@core/models';
import { IntegrationsApi } from '@core/api-services/integrations.api';
import { toApiError } from '@core/api/api-error';
import { FORM_UI } from '@shared/ui/form';

/** Criar ou editar um token da Utmify. Fecha com o token salvo. */
@Component({
  selector: 'app-token-dialog',
  imports: [FormField, HlmButton, HlmInput, HlmSpinner, HlmSwitch, FORM_UI],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">{{ ctx.token ? 'Editar token' : 'Novo token da Utmify' }}</h2>
      <p class="text-muted-foreground mt-1 text-sm">
        {{ ctx.token ? 'Trocar o token aqui vale para todos os projetos que o usam.' : 'Cadastre uma vez e escolha pelo apelido nas Configurações dos projetos.' }}
      </p>
    </div>
    <form class="flex flex-col gap-4" novalidate (submit)="save($event)">
      <app-field label="Apelido">
        <input hlmInput id="tk-label" autocomplete="off" placeholder="Conta SOS principal" [formField]="form.label" />
      </app-field>
      <app-field [label]="ctx.token ? 'Novo token' : 'Token'" [optional]="!!ctx.token" [hint]="ctx.token ? 'Vazio mantém o atual (' + ctx.token.tokenPreview + ').' : null">
        <input hlmInput id="tk-token" class="font-mono" autocomplete="off" spellcheck="false" placeholder="cole o token aqui" [formField]="form.token" />
      </app-field>
      <app-switch-row labelId="tk-active" label="Ativo" description="Tokens desativados somem dos seletores (os projetos que já usam continuam).">
        <hlm-switch [formField]="form.isActive" aria-labelledby="tk-active" aria-describedby="tk-active-desc" />
      </app-switch-row>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(undefined)">Cancelar</button>
        <button hlmBtn type="submit" [disabled]="saving()">
          @if (saving()) {
            <hlm-spinner class="size-4" aria-hidden="true" />
          }
          {{ ctx.token ? 'Salvar' : 'Criar token' }}
        </button>
      </div>
    </form>
  `,
})
export class TokenDialog {
  protected readonly ref = inject<BrnDialogRef<UtmifyToken | undefined>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ token: UtmifyToken | null }>();
  private readonly api = inject(IntegrationsApi);
  protected readonly saving = signal(false);

  private readonly model = signal({ label: this.ctx.token?.label ?? '', token: '', isActive: this.ctx.token?.isActive ?? true });
  protected readonly form = form(this.model, (p) => {
    required(p.label, { message: 'Informe um apelido para o token.' });
    minLength(p.label, 2, { message: 'Use ao menos 2 caracteres.' });
    maxLength(p.label, 120, { message: 'Use até 120 caracteres.' });
    required(p.token, { message: 'Cole o token da Utmify.', when: () => !this.ctx.token });
    validate(p.token, ({ value }) =>
      value().trim() && value().trim().length < 10 ? { kind: 'short', message: 'Token muito curto — verifique o token da Utmify.' } : undefined,
    );
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    const m = this.model();
    const token = m.token.trim();
    this.saving.set(true);
    try {
      const saved = this.ctx.token
        ? await firstValueFrom(this.api.updateToken(this.ctx.token.id, { label: m.label.trim(), isActive: m.isActive, ...(token ? { token } : {}) }))
        : await firstValueFrom(this.api.createToken({ label: m.label.trim(), token, isActive: m.isActive }));
      this.ref.close(saved);
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
