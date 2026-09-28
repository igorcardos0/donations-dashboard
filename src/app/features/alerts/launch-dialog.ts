import { Component, inject, signal } from '@angular/core';
import { FormField, form, required, validate } from '@angular/forms/signals';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { firstValueFrom } from 'rxjs';
import type { SentinelLaunch } from '@core/models';
import { SentinelApi } from '@core/api-services/sentinel.api';
import { toApiError } from '@core/api/api-error';
import { FORM_UI, SELECT_CLASS } from '@shared/ui/form';

export interface LaunchDialogContext {
  /** Projeto já escolhido no filtro; null = a pessoa escolhe no diálogo. */
  slug: string | null;
  projects: { slug: string; name: string }[];
}

/** "Monitorar lançamento": põe uma página em observação por 24 h. Fecha com o lançamento criado. */
@Component({
  selector: 'app-launch-dialog',
  imports: [FormField, HlmButton, HlmInput, HlmSpinner, FORM_UI],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Monitorar lançamento</h2>
      <p class="text-muted-foreground mt-1 text-sm">
        A página fica 24 h em observação: o painel confere se ela está no ar a cada 2 minutos, compara as doações com as primeiras 24 h das páginas irmãs e avisa em
        15 min, 1 h, 6 h e 24 h. Páginas novas entram sozinhas no primeiro checkout; use isto para acompanhar desde já.
      </p>
    </div>
    <form class="flex flex-col gap-4" novalidate (submit)="save($event)">
      @if (!ctx.slug) {
        <app-field label="Projeto">
          <select id="ld-projeto" [class]="selectClass" [formField]="form.slug">
            <option value="">Escolha o projeto</option>
            @for (p of ctx.projects; track p.slug) {
              <option [value]="p.slug">{{ p.name }}</option>
            }
          </select>
        </app-field>
      }
      <app-field label="Endereço da página" hint="https, de um domínio que já recebe doações neste projeto. A query string é ignorada.">
        <input hlmInput id="ld-url" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://doe.site.org/campanha" [formField]="form.url" />
      </app-field>
      @if (serverError()) {
        <p class="text-destructive text-sm" role="alert">{{ serverError() }}</p>
      }
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(undefined)">Cancelar</button>
        <button hlmBtn type="submit" [disabled]="saving()">
          @if (saving()) {
            <hlm-spinner class="size-4" aria-hidden="true" />
          }
          Monitorar por 24 h
        </button>
      </div>
    </form>
  `,
})
export class LaunchDialog {
  protected readonly ref = inject<BrnDialogRef<SentinelLaunch | undefined>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<LaunchDialogContext>();
  private readonly api = inject(SentinelApi);
  protected readonly selectClass = SELECT_CLASS;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<string | null>(null);

  private readonly model = signal({ slug: this.ctx.slug ?? '', url: '' });
  protected readonly form = form(this.model, (p) => {
    required(p.slug, { message: 'Escolha o projeto da página.' });
    required(p.url, { message: 'Informe o endereço da página.' });
    validate(p.url, ({ value }) => {
      const v = value().trim();
      if (!v) return undefined;
      try {
        return new URL(v).protocol === 'https:' ? undefined : { kind: 'https', message: 'Use o endereço com https://.' };
      } catch {
        return { kind: 'url', message: 'Endereço inválido. Ex.: https://doe.site.org/campanha' };
      }
    });
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    this.saving.set(true);
    this.serverError.set(null);
    try {
      this.ref.close(await firstValueFrom(this.api.startLaunch(this.model().slug, this.model().url.trim())));
    } catch (err) {
      this.serverError.set(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
