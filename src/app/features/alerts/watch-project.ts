import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideChevronUp } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { firstValueFrom } from 'rxjs';
import type { SentinelChannel, SentinelProjectWatch, SentinelSettingsResponse, SentinelWatch, SentinelWatchKey } from '@core/models';
import { SentinelApi } from '@core/api-services/sentinel.api';
import { toApiError } from '@core/api/api-error';
import {
  CHANNEL_LABELS,
  CHANNEL_ORDER,
  WATCH_ITEMS,
  type WatchDraft,
  campaignLine,
  channelSummary,
  newlyOff,
  projectWatchState,
  recommendedChannels,
  sameChannels,
  watchDraft,
  watchGroups,
  watchPatch,
} from '@domain/sentinel';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { SwitchRow } from '@shared/ui/form';

const STATE_TONES = {
  good: 'bg-status-good/12 text-status-good-text',
  warning: 'bg-status-serious/15 text-status-serious-text',
  muted: 'bg-muted text-muted-foreground',
} as const;

/**
 * Um projeto no "O que vigiar": vigiar ou não, "só com campanha no ar" e, para
 * cada tipo de alerta, Desligado / Painel / Telegram. As mudanças ficam em
 * rascunho até "Salvar"; desligar algo pede confirmação, porque encerra os
 * alertas abertos disso.
 */
@Component({
  selector: 'app-watch-project',
  imports: [HlmButton, HlmSpinner, HlmSwitch, HlmToggleGroupImports, NgIcon, SwitchRow],
  providers: [provideIcons({ lucideChevronDown, lucideChevronUp })],
  host: {
    class: 'bg-card ring-foreground/10 flex scroll-mt-20 flex-col gap-4 rounded-xl p-4 ring-1 sm:p-5',
    '[attr.id]': "'vigiar-' + project().slug",
  },
  template: `
    @let p = project();
    <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <h3 class="text-base font-semibold">{{ p.name }}</h3>
        <p class="text-muted-foreground text-xs">
          @if (basic()) {
            {{ p.enabled ? 'Vigiado' : 'Fora da vigilância' }}
          } @else {
            {{ summary() }}
          }
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" [class]="stateTone()">{{ state().label }}</span>
        @if (!basic() && !isRecommended()) {
          <span class="bg-muted rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap">Personalizado</span>
        }
        <button hlmBtn variant="outline" size="sm" type="button" [attr.aria-expanded]="expanded()" [attr.aria-controls]="bodyId()" (click)="toggleExpanded.emit()">
          <ng-icon [name]="expanded() ? 'lucideChevronUp' : 'lucideChevronDown'" aria-hidden="true" />
          {{ expanded() ? 'Fechar' : canEdit() ? 'Escolher o que vigiar' : 'Ver o que vigia' }}
          <span class="sr-only">em {{ p.name }}</span>
        </button>
      </div>
    </div>

    @if (expanded()) {
      <form [id]="bodyId()" class="flex flex-col gap-5 border-t pt-4" novalidate [attr.aria-label]="'O que vigiar em ' + p.name" (submit)="save($event)">
        <app-switch-row
          [labelId]="uid() + '-on'"
          label="Vigiar este projeto"
          description="Desligado: nada deste projeto é avaliado, nem o alerta antigo de conversão, e os alertas abertos dele são encerrados."
        >
          <hlm-switch
            [checked]="draft().enabled"
            [disabled]="!canEdit() || saving()"
            [aria-labelledby]="uid() + '-on'"
            [aria-describedby]="uid() + '-on-desc'"
            (checkedChange)="patchDraft({ enabled: $event })"
          />
        </app-switch-row>

        @if (!basic()) {
          <app-switch-row [labelId]="uid() + '-camp'" label="Só com campanha no ar" [description]="campaignHelp()">
            <hlm-switch
              [checked]="draft().onlyActiveCampaign"
              [disabled]="!canEdit() || saving()"
              [aria-labelledby]="uid() + '-camp'"
              [aria-describedby]="uid() + '-camp-desc'"
              (checkedChange)="patchDraft({ onlyActiveCampaign: $event })"
            />
          </app-switch-row>

          @for (g of groups(); track g.key) {
            <fieldset class="flex min-w-0 flex-col gap-3">
              <legend class="mb-1 text-sm font-semibold">{{ g.label }}</legend>
              @for (item of g.items; track item.key) {
                <div class="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div class="min-w-0">
                    <p class="text-sm font-medium" [id]="uid() + '-' + item.key">{{ item.label }}</p>
                    <p class="text-muted-foreground text-xs" [id]="uid() + '-' + item.key + '-desc'">
                      {{ item.help }}
                      @if (draft().channels[item.key] !== item.recommended) {
                        <span class="text-foreground">Recomendado: {{ channelLabels[item.recommended] }}.</span>
                      }
                    </p>
                  </div>
                  <hlm-toggle-group
                    type="single"
                    variant="outline"
                    size="sm"
                    class="shrink-0"
                    [nullable]="false"
                    [value]="draft().channels[item.key]"
                    [disabled]="!canEdit() || saving()"
                    [attr.aria-labelledby]="uid() + '-' + item.key"
                    [attr.aria-describedby]="uid() + '-' + item.key + '-desc'"
                    (valueChange)="setChannel(item.key, $event)"
                  >
                    @for (c of channels; track c) {
                      <button hlmToggleGroupItem type="button" [value]="c">{{ channelLabels[c] }}</button>
                    }
                  </hlm-toggle-group>
                </div>
              }
            </fieldset>
          }
        } @else {
          <p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" role="note">
            O servidor ainda não tem a escolha por tipo de alerta nem o "só com campanha no ar". Por enquanto dá para ligar e desligar o projeto inteiro.
          </p>
        }

        @if (canEdit()) {
          <div class="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            @if (!basic() && !draftIsRecommended()) {
              <button hlmBtn variant="ghost" type="button" class="sm:me-auto" [disabled]="saving()" (click)="useRecommended()">Voltar ao recomendado</button>
            }
            @if (dirty()) {
              <button hlmBtn variant="outline" type="button" [disabled]="saving()" (click)="discard()">Descartar</button>
            }
            <button hlmBtn type="submit" [disabled]="!dirty() || saving()">
              @if (saving()) {
                <hlm-spinner class="size-4" aria-hidden="true" />
              }
              Salvar
            </button>
          </div>
        }
      </form>
    }
  `,
})
export class WatchProject {
  readonly project = input.required<SentinelProjectWatch>();
  /** Sem catálogo = backend antigo: só o liga/desliga do projeto. */
  readonly watch = input<SentinelWatch | null>(null);
  readonly masterOn = input(true);
  readonly canEdit = input(false);
  readonly expanded = input(false);
  readonly toggleExpanded = output<void>();
  readonly saved = output<SentinelSettingsResponse>();

  private readonly api = inject(SentinelApi);
  private readonly confirm = inject(ConfirmService);

  protected readonly channels = CHANNEL_ORDER;
  protected readonly channelLabels = CHANNEL_LABELS;
  protected readonly saving = signal(false);

  protected readonly uid = computed(() => `wp-${this.project().slug}`);
  protected readonly bodyId = computed(() => `${this.uid()}-form`);
  protected readonly basic = computed(() => !this.watch()?.catalog.length);
  protected readonly groups = computed(() => watchGroups(this.watch()?.catalog ?? []));
  private readonly recommended = computed(() => recommendedChannels(this.watch()?.catalog ?? []));

  /**
   * Rascunho. Uma releitura do servidor (outro projeto salvo, por exemplo) não
   * apaga uma edição em andamento; depois de salvar, o salvo passa a ser a base.
   */
  protected readonly draft = linkedSignal<SentinelProjectWatch, WatchDraft>({
    source: this.project,
    computation: (p, prev) => (prev && watchPatch(watchDraft(prev.source), prev.value, this.recommended()) ? prev.value : watchDraft(p)),
  });
  private readonly patch = computed(() => watchPatch(watchDraft(this.project()), this.draft(), this.recommended()));
  readonly dirty = computed(() => this.patch() !== null);

  protected readonly state = computed(() => projectWatchState(this.project(), this.masterOn()));
  protected readonly stateTone = computed(() => STATE_TONES[this.state().tone]);
  protected readonly summary = computed(() => channelSummary(this.project().channels));
  protected readonly isRecommended = computed(() => sameChannels(this.project().channels, this.recommended()));
  protected readonly draftIsRecommended = computed(() => sameChannels(this.draft().channels, this.recommended()));
  protected readonly campaignHelp = computed(() => {
    const w = this.watch();
    if (!w) return null;
    const rule = `Pausa a vigilância quando o projeto não recebe checkouts com utm_campaign (menos de ${w.campaignRule.minCheckouts} nas últimas ${w.campaignRule.hours} h). Lançamentos continuam.`;
    return `${rule} ${campaignLine(this.project().campaign, w.campaignRule)}`;
  });

  protected patchDraft(change: Partial<WatchDraft>): void {
    this.draft.update((d) => ({ ...d, ...change }));
  }

  protected setChannel(key: SentinelWatchKey, value: unknown): void {
    if (!value) return; // nullable=false, mas por garantia: clicar no marcado não desmarca
    this.draft.update((d) => ({ ...d, channels: { ...d.channels, [key]: value as SentinelChannel } }));
  }

  protected useRecommended(): void {
    this.draft.update((d) => ({ ...d, channels: { ...this.recommended() } }));
  }

  protected discard(): void {
    this.draft.set(watchDraft(this.project()));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const patch = this.patch();
    if (!patch) return;
    const name = this.project().name;
    const saved = watchDraft(this.project());
    const off = newlyOff(saved, this.draft());
    if (patch.enabled === false) {
      const go = await this.confirm.ask({
        title: `Parar de vigiar ${name}?`,
        description: 'Nada deste projeto será avaliado (nem o alerta antigo de conversão) e os alertas abertos dele serão encerrados. Os outros projetos continuam vigiados.',
        confirmLabel: 'Parar de vigiar',
        destructive: true,
      });
      if (!go) return;
    } else if (off.length) {
      const names = off.map((k) => WATCH_ITEMS[k]?.label ?? k).join(', ');
      const go = await this.confirm.ask({
        title: off.length === 1 ? 'Desligar este alerta?' : `Desligar ${off.length} alertas?`,
        description: `${names}: deixa de ser vigiado em ${name}, e os alertas abertos disso são encerrados.`,
        confirmLabel: 'Desligar e salvar',
        destructive: true,
      });
      if (!go) return;
    }
    this.saving.set(true);
    try {
      this.saved.emit(await firstValueFrom(this.api.updateProject(this.project().slug, patch)));
      toast.success('Alterações salvas', { description: name });
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
