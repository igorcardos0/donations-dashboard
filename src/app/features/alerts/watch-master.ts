import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock, lucidePause, lucidePlay } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { firstValueFrom } from 'rxjs';
import type { SentinelChannel, SentinelGlobalPatch, SentinelSettingsResponse } from '@core/models';
import { SentinelApi } from '@core/api-services/sentinel.api';
import { toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { CHANNEL_LABELS, CHANNEL_ORDER, masterSwitchHint, parseQuietValue, quietLabel, quietOptions, quietValue } from '@domain/sentinel';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { SELECT_INLINE_CLASS } from '@shared/ui/form';

/**
 * Chave mestra da Sentinela, horário silencioso do Telegram e o canal dos
 * erros da API (tudo só admin). Cada escolha vale na hora: a mudança só
 * aparece depois que o servidor confirma, e desligar tudo pede confirmação.
 */
@Component({
  selector: 'app-watch-master',
  imports: [HlmButton, HlmToggleGroupImports, NgIcon],
  providers: [provideIcons({ lucideLock, lucidePause, lucidePlay })],
  host: { class: 'bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-4 ring-1 sm:p-5' },
  template: `
    @let s = response().settings;
    <h2 id="wm-title" class="text-base font-semibold">Sentinela</h2>

    @if (s.lockedOff) {
      <p class="text-muted-foreground flex items-start gap-2 text-sm" role="note">
        <ng-icon name="lucideLock" class="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          A Sentinela está <strong>trancada desligada no servidor</strong> (<code>SENTINEL_ENABLED=0</code>). Enquanto estiver assim, nada é vigiado e o painel não
          consegue ligar: é preciso liberar no <code>.env</code> do servidor.
        </span>
      </p>
    } @else {
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div class="min-w-0">
          <p class="text-sm font-medium">{{ s.global.enabled ? 'Ligada' : 'Desligada em todos os projetos' }}</p>
          <p class="text-muted-foreground text-xs">{{ hint() }}</p>
        </div>
        @if (canEditGlobal()) {
          <button hlmBtn variant="outline" size="sm" type="button" class="self-start" [disabled]="saving()" (click)="toggleMaster(!s.global.enabled)">
            <ng-icon [name]="s.global.enabled ? 'lucidePause' : 'lucidePlay'" aria-hidden="true" />
            {{ s.global.enabled ? 'Desligar tudo' : 'Ligar a Sentinela' }}
          </button>
        } @else if (!s.global.enabled) {
          <p class="text-muted-foreground text-xs">Só um administrador pode ligar a Sentinela.</p>
        }
      </div>
    }

    @if (global(); as g) {
      <div class="grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-1.5">
          @if (canEditGlobal()) {
            <label for="wm-quiet" class="text-sm font-medium">Horário silencioso do Telegram</label>
            <!-- [selected] em cada opção: o [value] no <select> chega antes das opções do @for. -->
            <select id="wm-quiet" aria-describedby="wm-quiet-hint" [class]="selectInline" [disabled]="saving()" (change)="setQuiet($any($event.target).value)">
              @for (o of quietChoices(); track o.value) {
                <option [value]="o.value" [selected]="o.value === quiet()">{{ o.label }}</option>
              }
            </select>
          } @else {
            <p class="text-sm font-medium">Horário silencioso do Telegram</p>
            <p class="text-sm">{{ quietText() }}</p>
          }
          <p id="wm-quiet-hint" class="text-muted-foreground text-xs">Nesse horário só alerta crítico vai para o Telegram. O resto continua aparecendo aqui no painel.</p>
        </div>

        @if (g.apiErrors; as api) {
          <div class="flex min-w-0 flex-col gap-1.5">
            <p id="wm-api" class="text-sm font-medium">Erros na API do backend</p>
            <hlm-toggle-group
              type="single"
              variant="outline"
              size="sm"
              [nullable]="false"
              [value]="api"
              [disabled]="!canEditGlobal() || saving()"
              aria-labelledby="wm-api"
              aria-describedby="wm-api-hint"
              (valueChange)="setApi($event)"
            >
              @for (c of channels; track c) {
                <button hlmToggleGroupItem type="button" [value]="c">{{ channelLabels[c] }}</button>
              }
            </hlm-toggle-group>
            <p id="wm-api-hint" class="text-muted-foreground text-xs">Mais de 2% das requisições com erro 5xx em 5 minutos. Não é de um projeto: só administradores veem.</p>
          </div>
        }
      </div>
    }
  `,
})
export class WatchMaster {
  readonly response = input.required<SentinelSettingsResponse>();
  /** Resposta do servidor depois de cada mudança (a tela troca o estado inteiro). */
  readonly saved = output<SentinelSettingsResponse>();

  private readonly api = inject(SentinelApi);
  private readonly confirm = inject(ConfirmService);
  private readonly session = inject(SessionService);

  protected readonly selectInline = SELECT_INLINE_CLASS;
  protected readonly channels = CHANNEL_ORDER;
  protected readonly channelLabels = CHANNEL_LABELS;
  protected readonly saving = signal(false);

  protected readonly canEditGlobal = computed(() => this.response().canEditGlobal && this.session.can('alertas.edit'));
  /** null = backend sem o "O que vigiar" (só a chave mestra). */
  protected readonly global = computed(() => this.response().watch?.global ?? null);
  protected readonly quiet = computed(() => quietValue(this.global()?.quietHours ?? null));
  protected readonly quietChoices = computed(() => quietOptions(this.global()?.quietHours ?? null));
  protected readonly quietText = computed(() => quietLabel(this.global()?.quietHours ?? null));

  protected readonly hint = computed(() => {
    const r = this.response();
    const s = r.settings;
    if (!s.global.enabled) {
      const base =
        'Nada é vigiado: nenhum alerta novo abre e nenhum aviso da Sentinela sai. O alerta antigo de conversão continua indo ao Telegram nos projetos com "Conversão caiu" no Telegram.';
      const extra = this.canEditGlobal() ? masterSwitchHint(s) : null;
      return extra ? `${base} ${extra}` : base;
    }
    const projects = r.watch?.projects;
    if (!projects) return 'Varredura a cada 5 minutos, comparando com o mesmo dia da semana e horário das 4 semanas anteriores.';
    const on = projects.filter((p) => p.enabled);
    const paused = on.filter((p) => p.onlyActiveCampaign && p.campaign && !p.campaign.active).length;
    const watching = on.length - paused;
    return `Vigiando ${watching} de ${projects.length} projetos agora${paused ? ` · ${paused} ${paused === 1 ? 'pausado' : 'pausados'} sem campanha no ar` : ''}. Varredura a cada 5 minutos.`;
  });

  protected async toggleMaster(enabled: boolean): Promise<void> {
    if (!enabled) {
      const go = await this.confirm.ask({
        title: 'Desligar a Sentinela inteira?',
        description:
          'Nenhum projeto será vigiado: pagamento parado, meio de pagamento parado e webhook com erro deixam de virar alerta, e nenhum aviso da Sentinela sai no Telegram.',
        confirmLabel: 'Desligar',
        destructive: true,
      });
      if (!go) return;
    }
    await this.save({ enabled }, enabled ? 'Sentinela ligada' : 'Sentinela desligada');
  }

  protected async setQuiet(value: string): Promise<void> {
    const q = parseQuietValue(value);
    await this.save({ quietHours: q }, q ? `Horário silencioso: ${quietLabel(q).toLowerCase()}` : 'Sem horário silencioso');
  }

  protected async setApi(value: unknown): Promise<void> {
    const channel = value as SentinelChannel | null;
    if (!channel || channel === this.global()?.apiErrors) return;
    await this.save({ apiErrors: channel }, `Erros na API: ${CHANNEL_LABELS[channel].toLowerCase()}`);
  }

  private async save(patch: SentinelGlobalPatch, done: string): Promise<void> {
    this.saving.set(true);
    try {
      this.saved.emit(await firstValueFrom(this.api.updateGlobal(patch)));
      toast.success(done);
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
