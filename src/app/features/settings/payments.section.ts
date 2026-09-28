import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormField, form, maxLength, pattern } from '@angular/forms/signals';
import { ActivatedRoute } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEye, lucideEyeOff, lucideKeyRound } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { firstValueFrom } from 'rxjs';
import type { Funnel, UpdateFunnelPayload } from '@core/models';
import { FunnelsApi } from '@core/api-services/funnels.api';
import { toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { PROVIDERS, URL_PATTERN, type WebhookProvider, normalizePixKeys, pixKeyList, textOrNull, webhookUrls } from '@domain/project-settings';
import { CopyButton } from '@shared/ui/copy-button';
import { SaveBar } from './save-bar';
import { SectionForm } from './section-form';
import { SETTINGS_UI, TEXTAREA_CLASS } from './settings-ui';

interface PaymentsModel {
  webhookProvider: WebhookProvider;
  transfeeraPixKeys: string;
  wooviPixKeys: string;
  givewpFormId: string;
  givewpMonthlyFormId: string;
  donationThankYouUrl: string;
  webhookSecret: string;
}

@Component({
  selector: 'app-settings-payments',
  imports: [FormField, HlmInput, HlmButton, NgIcon, CopyButton, SaveBar, SETTINGS_UI],
  providers: [provideIcons({ lucideEye, lucideEyeOff, lucideKeyRound })],
  template: `
    <form id="settings-payments" class="flex flex-col gap-5" novalidate (submit)="save($event)">
      @if (justCreated) {
        <div class="border-status-good/40 bg-status-good/8 rounded-xl border p-4 text-sm" role="status">
          <p class="font-medium">Projeto criado.</p>
          <p class="text-muted-foreground mt-1">Falta cadastrar as URLs de webhook abaixo no gateway{{ us() ? '' : ' e conferir o segredo e as chaves Pix' }}. Sem isso, as doações não chegam ao painel.</p>
        </div>
      }
      <fieldset class="contents" [disabled]="!store.canEdit()">
        @if (us()) {
          <app-settings-card title="Meio de pagamento" description="Projetos do exterior recebem por cartão no GiveWP, em dólares.">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-field label="Formulário GiveWP — doação avulsa" [optional]="true">
                <input hlmInput id="p-gw" placeholder="1284" [formField]="form.givewpFormId" />
              </app-field>
              <app-field label="Formulário GiveWP — doação mensal" [optional]="true">
                <input hlmInput id="p-gwm" placeholder="1290" [formField]="form.givewpMonthlyFormId" />
              </app-field>
              <app-field label="Página de agradecimento" [optional]="true" hint="Para onde o doador vai depois de pagar.">
                <input hlmInput id="p-ty" type="url" placeholder="https://exemplo.org/obrigado" [formField]="form.donationThankYouUrl" />
              </app-field>
            </div>
          </app-settings-card>
        } @else {
          <app-settings-card title="Meio de pagamento" description="Gateway que processa o Pix do checkout.">
            <fieldset>
              <legend class="sr-only">Gateway</legend>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                @for (p of providers; track p.value) {
                  <label
                    class="has-checked:border-foreground has-checked:bg-muted/50 has-focus-visible:ring-ring/50 flex cursor-pointer gap-3 rounded-lg border p-3 has-focus-visible:ring-3 has-disabled:cursor-not-allowed"
                  >
                    <input
                      type="radio"
                      name="p-provider"
                      class="accent-foreground mt-0.5"
                      [value]="p.value"
                      [checked]="model().webhookProvider === p.value"
                      (change)="form.webhookProvider().value.set(p.value)"
                    />
                    <span class="flex flex-col">
                      <span class="text-sm font-medium">{{ p.label }}</span>
                      <span class="text-muted-foreground text-xs">{{ p.description }}</span>
                    </span>
                  </label>
                }
              </div>
            </fieldset>
            @if (providerChanged()) {
              <p class="text-muted-foreground text-xs" role="status">
                Ao salvar, o Pix direto pela Woovi fica {{ model().webhookProvider === 'woovi' ? 'ligado' : 'desligado' }} (em Rastreamento e envios).
              </p>
            }
          </app-settings-card>
        }

        <app-settings-card title="URLs de webhook" description="Cadastre estas URLs no gateway. Sem elas, as doações não chegam ao painel.">
          <ol class="flex flex-col gap-3">
            @for (u of urls(); track u.key; let i = $index) {
              <li class="flex gap-3">
                <span class="bg-muted flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium" aria-hidden="true">{{ i + 1 }}</span>
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-medium">{{ u.label }}</p>
                  <div class="bg-muted/50 mt-1 flex items-center gap-1 rounded-md border ps-2.5">
                    <code class="min-w-0 flex-1 truncate py-1.5 text-xs" [title]="u.url">{{ u.url }}</code>
                    <app-copy-button [value]="u.url" label="URL" />
                  </div>
                  <p class="text-muted-foreground mt-1 text-xs">{{ u.hint }}</p>
                </div>
              </li>
            }
          </ol>
        </app-settings-card>

        @if (!us()) {
          <app-settings-card title="Segredo do webhook" description="Valida que o webhook do Pix direto veio mesmo da sua conta InfoPago.">
            <div class="flex flex-wrap items-end gap-3">
              <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                <span class="text-sm font-medium" id="p-secret-label">Segredo atual</span>
                <div class="bg-muted/50 flex h-8 items-center gap-1 rounded-lg border ps-2.5" aria-labelledby="p-secret-label" role="group">
                  <code class="min-w-0 flex-1 truncate text-xs">{{ revealed() ?? (funnel().webhookSecretPreview ? '••••••••' + funnel().webhookSecretPreview : 'não definido') }}</code>
                  @if (revealed(); as s) {
                    <app-copy-button [value]="s" label="segredo" />
                  }
                </div>
              </div>
              @if (canReveal() && funnel().webhookSecretPreview) {
                <button hlmBtn variant="outline" type="button" [disabled]="revealing()" (click)="toggleReveal()">
                  <ng-icon [name]="revealed() ? 'lucideEyeOff' : 'lucideEye'" /> {{ revealed() ? 'Ocultar' : 'Revelar' }}
                </button>
              }
            </div>
            <app-field label="Novo segredo" [optional]="true" hint="Deixe vazio para manter o atual. O segredo não pode ser apagado, só trocado.">
              <input hlmInput id="p-new-secret" autocomplete="off" spellcheck="false" class="font-mono" [formField]="form.webhookSecret" />
            </app-field>
          </app-settings-card>

          <app-settings-card title="Chaves Pix" description="Uma por linha. É por elas que o servidor descobre de qual projeto é um Pix direto.">
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <app-field label="Chaves da conta InfoPago" [optional]="true" [hint]="countHint(model().transfeeraPixKeys)">
                <textarea id="p-keys" rows="4" [class]="textareaClass" spellcheck="false" placeholder="doar@projeto.org&#10;12345678000190" [formField]="form.transfeeraPixKeys"></textarea>
              </app-field>
              @if (showWoovi()) {
                <app-field label="Chaves estáticas da Woovi" [optional]="true" [hint]="'Cada chave só pode pertencer a um projeto. ' + countHint(model().wooviPixKeys)">
                  <textarea id="p-wkeys" rows="4" [class]="textareaClass" spellcheck="false" [formField]="form.wooviPixKeys"></textarea>
                </app-field>
              }
            </div>
          </app-settings-card>

          <app-settings-card title="Cartão (GiveWP)" description="Opcional: formulários de cartão ligados a este projeto no site.">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-field label="Formulário GiveWP — avulso" [optional]="true">
                <input hlmInput id="p-gw" placeholder="8" [formField]="form.givewpFormId" />
              </app-field>
              <app-field label="Formulário GiveWP — mensal" [optional]="true">
                <input hlmInput id="p-gwm" placeholder="22" [formField]="form.givewpMonthlyFormId" />
              </app-field>
            </div>
          </app-settings-card>
        }
      </fieldset>
      @if (store.canEdit()) {
        <app-save-bar [dirty]="dirty()" [saving]="saving()" (discard)="discard()" />
      }
    </form>
  `,
})
export class PaymentsSection extends SectionForm<PaymentsModel> {
  private readonly api = inject(FunnelsApi);
  private readonly config = inject(RUNTIME_CONFIG);
  /** Chegou do assistente de novo projeto. */
  protected readonly justCreated = inject(ActivatedRoute).snapshot.queryParamMap.has('novo');
  protected readonly providers = PROVIDERS;
  protected readonly textareaClass = TEXTAREA_CLASS;

  /** Segredo em texto claro; some quando o projeto é salvo (pode ter trocado). */
  protected readonly revealed = linkedSignal<Funnel, string | null>({ source: this.funnel, computation: () => null });
  protected readonly revealing = signal(false);
  /** GET /funnels/:id/secret exige abrigos.secret no backend. */
  protected readonly canReveal = computed(() => this.session.can('abrigos.secret'));
  private readonly session = inject(SessionService);

  protected readonly form = form(this.model, (p) => {
    for (const k of ['givewpFormId', 'givewpMonthlyFormId'] as const) maxLength(p[k], 32, { message: 'Use até 32 caracteres.' });
    maxLength(p.donationThankYouUrl, 500, { message: 'Use até 500 caracteres.' });
    pattern(p.donationThankYouUrl, URL_PATTERN, { message: 'Use um link completo, começando com https://' });
    maxLength(p.webhookSecret, 255, { message: 'Use até 255 caracteres.' });
  });

  protected readonly us = computed(() => this.funnel().donationRegionUs);
  protected readonly providerChanged = computed(() => this.model().webhookProvider !== this.funnel().webhookProvider);
  protected readonly showWoovi = computed(
    () => this.model().webhookProvider === 'woovi' || this.funnel().wooviDirectDonationEnabled || !!this.funnel().wooviPixKeys,
  );
  protected readonly urls = computed(() => {
    const f = this.funnel();
    const provider = this.model().webhookProvider;
    return webhookUrls(
      { ...f, webhookProvider: provider, wooviDirectDonationEnabled: this.providerChanged() ? provider === 'woovi' : f.wooviDirectDonationEnabled },
      this.config.webhookPublicBaseUrl,
    );
  });

  protected countHint(text: string): string {
    const n = pixKeyList(normalizePixKeys(text)).length;
    return n === 1 ? '1 chave.' : `${n} chaves.`;
  }

  protected async toggleReveal(): Promise<void> {
    if (this.revealed()) {
      this.revealed.set(null);
      return;
    }
    this.revealing.set(true);
    try {
      this.revealed.set((await firstValueFrom(this.api.secret(this.funnel().id))) ?? null);
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.revealing.set(false);
    }
  }

  protected toModel(f: Funnel): PaymentsModel {
    return {
      webhookProvider: (f.webhookProvider as WebhookProvider) || 'infopago',
      transfeeraPixKeys: f.transfeeraPixKeys ?? '',
      wooviPixKeys: f.wooviPixKeys ?? '',
      givewpFormId: f.givewpFormId ?? '',
      givewpMonthlyFormId: f.givewpMonthlyFormId ?? '',
      donationThankYouUrl: f.donationThankYouUrl ?? '',
      webhookSecret: '',
    };
  }

  protected toPayload(m: PaymentsModel): UpdateFunnelPayload {
    const f = this.funnel();
    const out: UpdateFunnelPayload = {
      givewpFormId: textOrNull(m.givewpFormId),
      givewpMonthlyFormId: textOrNull(m.givewpMonthlyFormId),
      donationThankYouUrl: f.donationRegionUs ? textOrNull(m.donationThankYouUrl) : f.donationThankYouUrl,
    };
    if (!f.donationRegionUs) {
      out.webhookProvider = m.webhookProvider;
      // Quem liga o Pix direto da Woovi de fato é esta flag (o gateway sozinho é só rótulo).
      if (m.webhookProvider !== f.webhookProvider) out.wooviDirectDonationEnabled = m.webhookProvider === 'woovi';
      out.transfeeraPixKeys = normalizePixKeys(m.transfeeraPixKeys);
      out.wooviPixKeys = normalizePixKeys(m.wooviPixKeys);
    }
    const secret = textOrNull(m.webhookSecret);
    if (secret) out.webhookSecret = secret;
    return out;
  }
}
