import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock, lucidePause, lucidePlay } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { firstValueFrom } from 'rxjs';
import type { SentinelSettings } from '@core/models';
import { SentinelApi } from '@core/api-services/sentinel.api';
import { toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { SentinelStore } from '@core/sentinel/sentinel.store';
import { masterSwitchHint, projectWatched } from '@domain/sentinel';
import { ConfirmService } from '@shared/ui/confirm-dialog';

/**
 * Interruptor da Sentinela (docs/futuro/03 §3): a chave mestra (só admin) e o
 * projeto atual. Botão em vez de `hlm-switch` de propósito: a mudança só vale
 * depois que o servidor confirma, e desligar pede confirmação — um interruptor
 * que volta sozinho depois de "cancelar" mostraria um estado que não existe.
 */
@Component({
  selector: 'app-sentinel-switch',
  imports: [HlmButton, NgIcon],
  providers: [provideIcons({ lucideLock, lucidePause, lucidePlay })],
  host: { class: 'block' },
  template: `
    @if (settings(); as s) {
      <section class="bg-card flex flex-col gap-3 rounded-xl border p-4" aria-labelledby="sn-switch">
        <h2 id="sn-switch" class="text-sm font-semibold">Vigia de pagamentos</h2>

        @if (s.lockedOff) {
          <p class="text-muted-foreground flex items-start gap-2 text-sm" role="note">
            <ng-icon name="lucideLock" class="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              A Sentinela está <strong>trancada desligada no servidor</strong> (<code>SENTINEL_ENABLED=0</code>). Enquanto estiver assim, nada é vigiado e o painel não
              consegue ligar: é preciso liberar no <code>.env</code> do servidor.
            </span>
          </p>
        } @else {
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="text-sm font-medium">{{ stateLabel() }}</p>
              <p class="text-muted-foreground text-xs">{{ stateHint() }}</p>
            </div>

            @if (!canEdit()) {
              <p class="text-muted-foreground shrink-0 text-xs">Você não tem permissão para ligar ou desligar.</p>
            } @else if (!canEditGlobal() && !s.global.enabled) {
              <p class="text-muted-foreground shrink-0 text-xs">Só um administrador pode ligar a Sentinela.</p>
            } @else {
              <div class="flex shrink-0 flex-wrap gap-2">
                @if (canEditGlobal()) {
                  <button hlmBtn variant="outline" size="sm" type="button" [disabled]="saving()" (click)="toggle('*', !s.global.enabled)">
                    <ng-icon [name]="s.global.enabled ? 'lucidePause' : 'lucidePlay'" aria-hidden="true" />
                    {{ s.global.enabled ? 'Desligar tudo' : 'Ligar a Sentinela' }}
                  </button>
                }
                @if (s.global.enabled) {
                  <button hlmBtn variant="outline" size="sm" type="button" [disabled]="saving()" (click)="toggle(slug(), !projectEnabled())">
                    <ng-icon [name]="projectEnabled() ? 'lucidePause' : 'lucidePlay'" aria-hidden="true" />
                    {{ projectEnabled() ? 'Não vigiar este projeto' : 'Vigiar este projeto' }}
                  </button>
                }
              </div>
            }
          </div>
        }
      </section>
    }
  `,
})
export class SentinelSwitch {
  readonly slug = input.required<string>();
  readonly projectName = input.required<string>();
  /** Avisa a tela para reler o farol depois de cada mudança. */
  readonly changed = output<void>();

  private readonly api = inject(SentinelApi);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly store = inject(SentinelStore);

  protected readonly settings = signal<SentinelSettings | null>(null);
  protected readonly canEditGlobal = signal(false);
  protected readonly saving = signal(false);

  protected readonly canEdit = computed(() => this.session.can('alertas.edit'));
  protected readonly projectEnabled = computed(() => {
    const s = this.settings();
    return s ? projectWatched(s, this.slug()) : false;
  });

  protected readonly stateLabel = computed(() => {
    const s = this.settings();
    if (!s) return '';
    if (!s.global.enabled) return 'Sentinela desligada em todos os projetos';
    return this.projectEnabled() ? `Vigiando ${this.projectName()}` : `${this.projectName()} fora da vigilância`;
  });

  protected readonly stateHint = computed(() => {
    const s = this.settings();
    if (!s) return '';
    if (!s.global.enabled) {
      const hint = masterSwitchHint(s);
      const base = 'Nada é vigiado: nenhum alerta é aberto e nenhum aviso sai no Telegram.';
      return this.canEditGlobal() && hint ? `${base} ${hint}` : base;
    }
    if (!this.projectEnabled()) return 'Os outros projetos continuam vigiados. Os alertas já abertos deste ficaram como estavam.';
    return 'Varredura a cada 5 minutos, comparando com o mesmo dia da semana e horário das 4 semanas anteriores.';
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      const r = await firstValueFrom(this.api.settings());
      this.settings.set(r.settings);
      this.canEditGlobal.set(r.canEditGlobal);
    } catch {
      // Sem o interruptor a tela ainda serve: a lista de lançamentos mostra o erro.
      this.settings.set(null);
    }
  }

  protected async toggle(slug: string, enabled: boolean): Promise<void> {
    const master = slug === '*';
    if (!enabled) {
      const go = await this.confirm.ask({
        title: master ? 'Desligar a Sentinela inteira?' : `Parar de vigiar ${this.projectName()}?`,
        description: master
          ? 'Nenhum projeto será vigiado: checkouts sem pagamento, gateway parado e webhook com erro deixam de virar alerta, e nenhum aviso sai no Telegram.'
          : 'Este projeto sai da varredura de 5 minutos e os lançamentos dele param de avançar. Os outros projetos continuam vigiados.',
        confirmLabel: 'Desligar',
        destructive: true,
      });
      if (!go) return;
    }
    this.saving.set(true);
    try {
      const r = await firstValueFrom(this.api.setEnabled(slug, enabled));
      this.settings.set(r.settings);
      this.canEditGlobal.set(r.canEditGlobal);
      toast.success(enabled ? 'Sentinela ligada' : 'Sentinela desligada', {
        description: master ? 'Vale para todos os projetos.' : this.projectName(),
      });
      // Sino, faixa de crítico e farol leem do store: sem isto, ficariam
      // mostrando o estado antigo até o próximo polling de 60 s.
      await this.store.refresh();
      this.changed.emit();
    } catch (err) {
      toast.error(toApiError(err).message);
      await this.load();
    } finally {
      this.saving.set(false);
    }
  }
}
