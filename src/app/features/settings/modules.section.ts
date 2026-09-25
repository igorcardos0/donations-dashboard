import { Component, inject } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import type { Funnel, ProjectModules, UpdateFunnelPayload } from '@core/models';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { resolveModules } from '@domain/project-modules';
import { SaveBar } from './save-bar';
import { SectionForm } from './section-form';
import { SETTINGS_UI } from './settings-ui';

interface ModulesModel {
  manualRecords: boolean;
  appAttribution: boolean;
  campaignViews: boolean;
  manualPaymentConfirmation: boolean;
}

@Component({
  selector: 'app-settings-modules',
  imports: [FormField, HlmSwitch, SaveBar, SETTINGS_UI],
  template: `
    <form id="settings-modules" class="flex flex-col gap-5" novalidate (submit)="save($event)">
      @if (!supported) {
        <p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" role="note">
          O servidor ainda não guarda os módulos por projeto. Por enquanto valem os padrões abaixo (o projeto "daniel" tem todos ligados). Ver
          docs/backend/03-modulos-por-projeto.md.
        </p>
      }
      <fieldset class="contents" [disabled]="!store.canEdit() || !supported">
        <app-settings-card title="Módulos do painel" description="Telas e ações extras que só alguns projetos usam. Desligar um módulo não apaga dados.">
          <app-switch-row
            labelId="m-views"
            label="Visões de campanha em Doações"
            description="Troca as abas por Campanha, Campanha recorrente e Automáticos (doações com e sem página de campanha)."
          >
            <hlm-switch [formField]="form.campaignViews" aria-labelledby="m-views" aria-describedby="m-views-desc" />
          </app-switch-row>
          <app-switch-row
            labelId="m-manual-pay"
            label="Conferência manual"
            description='Botões "Marcar como pago" e "Enviar" e edição de valor/telefone na lista de Doações.'
          >
            <hlm-switch [formField]="form.manualPaymentConfirmation" aria-labelledby="m-manual-pay" aria-describedby="m-manual-pay-desc" />
          </app-switch-row>
          <app-switch-row labelId="m-manual" label="Registros manuais" description="Tabela com campos definidos pelo projeto, para doações fora do checkout.">
            <hlm-switch [formField]="form.manualRecords" aria-labelledby="m-manual" aria-describedby="m-manual-desc" />
          </app-switch-row>
          <app-switch-row labelId="m-app" label="Atribuição do app" description="Liga o redirect do app à doação que veio depois dele.">
            <hlm-switch [formField]="form.appAttribution" aria-labelledby="m-app" aria-describedby="m-app-desc" />
          </app-switch-row>
        </app-settings-card>
        @if (supported && !funnel().modules) {
          <p class="text-muted-foreground text-xs">
            Este projeto ainda não tem módulos salvos; os valores acima são o padrão{{ funnel().slug === 'daniel' ? ' herdado do painel antigo' : '' }}. Ao salvar, passam a
            valer os escolhidos aqui.
          </p>
        }
      </fieldset>
      @if (store.canEdit() && supported) {
        <app-save-bar [dirty]="dirty()" [saving]="saving()" (discard)="discard()" />
      }
    </form>
  `,
})
export class ModulesSection extends SectionForm<ModulesModel> {
  /** Backend com o campo `modules` (config.json → features.modules). */
  protected readonly supported = inject(RUNTIME_CONFIG).features.modules;
  protected readonly form = form(this.model);

  protected toModel(f: Funnel): ModulesModel {
    const m = resolveModules(f);
    return {
      manualRecords: m.manualRecords,
      appAttribution: m.appAttribution,
      campaignViews: m.recordViews === 'campaign_split',
      manualPaymentConfirmation: m.manualPaymentConfirmation,
    };
  }

  /** Só manda `modules` quando o efetivo muda (projetos sem a coluna continuam no fallback). */
  protected toPayload(m: ModulesModel): UpdateFunnelPayload {
    const modules: ProjectModules = {
      manualRecords: m.manualRecords,
      appAttribution: m.appAttribution,
      recordViews: m.campaignViews ? 'campaign_split' : 'standard',
      manualPaymentConfirmation: m.manualPaymentConfirmation,
    };
    const current = resolveModules(this.funnel());
    const same = (Object.keys(modules) as (keyof ProjectModules)[]).every((k) => modules[k] === current[k]);
    return same ? {} : { modules };
  }
}
