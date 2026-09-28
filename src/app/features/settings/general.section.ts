import { Component } from '@angular/core';
import { FormField, form, maxLength, required } from '@angular/forms/signals';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import type { Funnel, UpdateFunnelPayload } from '@core/models';
import { DASHBOARD_TZ_OPTIONS, INFOPAGO_ACCOUNTS, isStorageKind } from '@domain/project-settings';
import { SaveBar } from './save-bar';
import { SectionForm } from './section-form';
import { SELECT_CLASS, SETTINGS_UI } from './settings-ui';

interface GeneralModel {
  name: string;
  isActive: boolean;
  region: 'br' | 'us';
  timezone: string;
  infopagoAccount: string;
}

@Component({
  selector: 'app-settings-general',
  imports: [FormField, HlmInput, HlmSwitch, SaveBar, SETTINGS_UI],
  template: `
    <form id="settings-general" class="flex flex-col gap-5" novalidate (submit)="save($event)">
      <fieldset class="contents" [disabled]="!store.canEdit()">
        <app-settings-card title="Identificação">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <app-field label="Nome do projeto">
              <input hlmInput id="g-name" autocomplete="off" [formField]="form.name" />
            </app-field>
            <app-field label="Identificador" labelFor="g-slug" hint="Usado nas URLs e nos webhooks. Não muda depois de criado.">
              <input hlmInput id="g-slug" class="font-mono" [value]="funnel().slug" readonly />
            </app-field>
          </div>
          <app-switch-row
            labelId="g-active"
            label="Projeto ativo"
            description="Inativo: continua recebendo webhooks, mas sai das listas e do seletor de projetos por padrão."
          >
            <hlm-switch [formField]="form.isActive" aria-labelledby="g-active" aria-describedby="g-active-desc" />
          </app-switch-row>
        </app-settings-card>

        <app-settings-card title="Região e tipo">
          <fieldset class="flex flex-col gap-2">
            <legend class="mb-2 text-sm font-medium">Região da doação</legend>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              @for (r of regions; track r.value) {
                <label
                  class="has-checked:border-foreground has-checked:bg-muted/50 has-focus-visible:ring-ring/50 flex cursor-pointer gap-3 rounded-lg border p-3 has-focus-visible:ring-3"
                >
                  <input type="radio" name="g-region" class="accent-foreground mt-0.5" [value]="r.value" [checked]="model().region === r.value" (change)="setRegion(r.value)" />
                  <span class="flex flex-col">
                    <span class="text-sm font-medium">{{ r.label }}</span>
                    <span class="text-muted-foreground text-xs">{{ r.description }}</span>
                  </span>
                </label>
              }
            </div>
          </fieldset>
          <dl class="grid grid-cols-1 gap-1 text-sm">
            <dt class="font-medium">Tipo de projeto</dt>
            <dd class="text-muted-foreground">
              {{ storage() ? 'Simples — só armazena os Pix recebidos (sem Utmify/Meta pelo checkout)' : 'Completo — checkout, Pix direto e envios para Utmify e Meta' }}.
              O tipo é definido na criação.
            </dd>
          </dl>
        </app-settings-card>

        <app-settings-card title="Conferência com a Utmify">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <app-field
              label="Fuso do dashboard na Utmify"
              hint="Mesmo fuso da conta de anúncio: a Utmify puxa o gasto da Meta nele. Só pré-seleciona a conferência no painel; não muda o que é enviado."
            >
              <select id="g-tz" [class]="selectClass" [formField]="form.timezone">
                @for (o of timezones; track o.value) {
                  <option [value]="'' + o.value">{{ o.label }}</option>
                }
              </select>
            </app-field>
            @if (!storage() && model().region === 'br') {
              <app-field label="Conta InfoPago" hint="Conta que valida os webhooks do checkout deste projeto.">
                <select id="g-account" [class]="selectClass" [formField]="form.infopagoAccount">
                  @for (a of accounts; track a.value) {
                    <option [value]="a.value">{{ a.label }}</option>
                  }
                </select>
              </app-field>
            }
          </div>
        </app-settings-card>
      </fieldset>
      @if (store.canEdit()) {
        <app-save-bar [dirty]="dirty()" [saving]="saving()" (discard)="discard()" />
      }
    </form>
  `,
})
export class GeneralSection extends SectionForm<GeneralModel> {
  protected readonly selectClass = SELECT_CLASS;
  protected readonly timezones = DASHBOARD_TZ_OPTIONS;
  protected readonly accounts = INFOPAGO_ACCOUNTS;
  protected readonly regions = [
    { value: 'br' as const, label: 'Brasil', description: 'Pix (InfoPago, Woovi ou Iugu), em reais.' },
    { value: 'us' as const, label: 'Exterior (EUA)', description: 'Cartão pelo GiveWP, em dólares.' },
  ];

  protected readonly form = form(this.model, (p) => {
    required(p.name, { message: 'Informe o nome do projeto.' });
    maxLength(p.name, 120, { message: 'Use até 120 caracteres.' });
  });

  protected storage(): boolean {
    return isStorageKind(this.funnel().kind);
  }

  protected setRegion(region: 'br' | 'us'): void {
    this.form.region().value.set(region);
  }

  protected toModel(f: Funnel): GeneralModel {
    return {
      name: f.name,
      isActive: f.isActive,
      region: f.donationRegionUs ? 'us' : 'br',
      timezone: String(f.utmifyDashboardTimezone ?? -3),
      infopagoAccount: f.infopagoAccount || 'sos_animal_help',
    };
  }

  protected toPayload(m: GeneralModel): UpdateFunnelPayload {
    return {
      name: m.name.trim(),
      isActive: m.isActive,
      donationRegionUs: m.region === 'us',
      utmifyDashboardTimezone: Number(m.timezone),
      infopagoAccount: m.infopagoAccount,
    };
  }
}
