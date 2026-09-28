import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTrash2 } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { firstValueFrom } from 'rxjs';
import { FunnelsApi } from '@core/api-services/funnels.api';
import { toApiError } from '@core/api/api-error';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ProjectsStore } from '@core/project/projects.store';
import { absoluteApiUrl, isStorageKind } from '@domain/project-settings';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { CopyButton } from '@shared/ui/copy-button';
import { SETTINGS_UI } from './settings-ui';
import { SettingsStore } from './settings.store';

@Component({
  selector: 'app-settings-advanced',
  imports: [HlmButton, NgIcon, CopyButton, SETTINGS_UI],
  providers: [provideIcons({ lucideTrash2 })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-settings-card title="Dados técnicos" description="Gerados na criação do projeto. Úteis para suporte e para conferir o banco.">
      <dl class="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
        @for (row of technical(); track row.label) {
          <dt class="text-muted-foreground">{{ row.label }}</dt>
          <dd class="flex min-w-0 items-center gap-1">
            <code class="truncate text-xs">{{ row.value }}</code>
            @if (row.copy) {
              <app-copy-button [value]="row.value" [label]="row.label.toLowerCase()" />
            }
          </dd>
        }
      </dl>
    </app-settings-card>

    @if (store.canDelete()) {
      <section class="border-destructive/40 flex flex-col gap-3 rounded-xl border p-5" aria-labelledby="adv-danger">
        <h2 id="adv-danger" class="text-destructive text-base font-semibold">Excluir projeto</h2>
        <p class="text-muted-foreground text-sm">
          Apaga a configuração do projeto, a tabela <code class="text-xs">{{ funnel().icTableName }}</code> (todos os registros) e a tabela
          <code class="text-xs">{{ funnel().webhookTableName }}</code> (payloads dos webhooks). Tokens da Utmify e pixels não são apagados. Não dá para desfazer.
        </p>
        <div>
          <button hlmBtn variant="destructive" type="button" [disabled]="deleting()" (click)="remove()">
            <ng-icon name="lucideTrash2" /> Excluir projeto…
          </button>
        </div>
      </section>
    }
  `,
})
export class AdvancedSection {
  protected readonly store = inject(SettingsStore);
  private readonly api = inject(FunnelsApi);
  private readonly projects = inject(ProjectsStore);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly config = inject(RUNTIME_CONFIG);

  protected readonly funnel = computed(() => this.store.funnel()!);
  protected readonly deleting = signal(false);

  protected readonly technical = computed(() => {
    const f = this.funnel();
    return [
      { label: 'Identificador', value: f.slug, copy: true },
      { label: 'Chave interna', value: f.funnelKey, copy: true },
      { label: 'Marcador do TXID', value: f.txidFlowMarker, copy: false },
      { label: 'Tabela de registros', value: f.icTableName, copy: false },
      { label: 'Tabela de webhooks', value: f.webhookTableName, copy: false },
      { label: 'Tipo', value: isStorageKind(f.kind) ? `${f.kind} (simples)` : 'full (completo)', copy: false },
      { label: 'Webhook compartilhado (legado)', value: absoluteApiUrl(this.config.webhookPublicBaseUrl, f.webhookSharedApiPath), copy: true },
      { label: 'Criado em', value: new Date(f.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }), copy: false },
      { label: 'Atualizado em', value: new Date(f.updatedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }), copy: false },
    ];
  });

  protected async remove(): Promise<void> {
    const f = this.funnel();
    const ok = await this.confirm.ask({
      title: `Excluir "${f.name}"?`,
      description: `Os registros (${f.icTableName}) e os payloads dos webhooks (${f.webhookTableName}) serão apagados de vez.`,
      confirmLabel: 'Excluir projeto',
      destructive: true,
      typeToConfirm: f.slug,
    });
    if (!ok) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.remove(f.id));
      this.projects.remove(f.slug);
      toast.success(`Projeto "${f.name}" excluído`);
      await this.router.navigateByUrl('/projetos');
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.deleting.set(false);
    }
  }
}
