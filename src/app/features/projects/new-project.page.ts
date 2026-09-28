import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormField, form, maxLength, pattern, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideArrowRight, lucideCheck } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { catchError, firstValueFrom, of } from 'rxjs';
import type { CreateFunnelPayload } from '@core/models';
import { FunnelsApi } from '@core/api-services/funnels.api';
import { IntegrationsApi } from '@core/api-services/integrations.api';
import { toApiError } from '@core/api/api-error';
import { type HasUnsavedChanges, trackUnsavedChanges } from '@core/state/unsaved-changes';
import { ProjectsStore } from '@core/project/projects.store';
import {
  DASHBOARD_TZ_OPTIONS,
  PROVIDERS,
  URL_PATTERN,
  type WebhookProvider,
  funnelKeyFor,
  icTableFor,
  idOrNull,
  normalizePixKeys,
  pixKeyList,
  providerLabel,
  slugIssue,
  slugify,
  textOrNull,
  timezoneLabel,
  txidMarkerFor,
} from '@domain/project-settings';
import { productPreview, resolveProject } from '@domain/tracking';
import { PageHeader } from '@shared/ui/page-header';
import { SELECT_CLASS, SETTINGS_UI, TEXTAREA_CLASS } from '../settings/settings-ui';
import { tokenText } from '../settings/tracking-fields';

interface NewProjectModel {
  name: string;
  slug: string;
  region: 'br' | 'us';
  kind: 'full' | 'infopago_storage';
  timezone: string;
  provider: WebhookProvider;
  webhookSecret: string;
  transfeeraPixKeys: string;
  wooviPixKeys: string;
  givewpFormId: string;
  givewpMonthlyFormId: string;
  donationThankYouUrl: string;
  utmifyEnabled: boolean;
  capiEnabled: boolean;
  utmifyTokenId: string;
  utmifyPlatform: string;
  productLabel: string;
  productCode: string;
  leadMatchPixelKey: string;
  directDonationEnabled: boolean;
  firstNameFallbackEnabled: boolean;
}

const STEPS = [
  { key: 'basico', label: 'Básico' },
  { key: 'pagamento', label: 'Pagamento' },
  { key: 'rastreamento', label: 'Rastreamento' },
  { key: 'revisao', label: 'Revisão' },
] as const;

/** Campos validados ao sair de cada passo. */
const STEP_FIELDS: (keyof NewProjectModel)[][] = [
  ['name', 'slug'],
  ['webhookSecret', 'givewpFormId', 'givewpMonthlyFormId', 'donationThankYouUrl'],
  ['utmifyPlatform', 'productLabel', 'productCode'],
  [],
];

@Component({
  selector: 'app-new-project-page',
  imports: [FormField, HlmButton, HlmInput, HlmSpinner, HlmSwitch, NgIcon, PageHeader, RouterLink, SETTINGS_UI],
  providers: [provideIcons({ lucideArrowLeft, lucideArrowRight, lucideCheck })],
  host: { class: 'mx-auto flex w-full max-w-3xl flex-col gap-5', '(window:beforeunload)': 'onBeforeUnload($event)' },
  template: `
    <app-page-header title="Novo projeto" description="Quatro passos. Tudo pode ser ajustado depois em Configurações.">
      <a hlmBtn variant="ghost" routerLink="/projetos">Cancelar</a>
    </app-page-header>

    <nav aria-label="Passos">
      <ol class="grid grid-cols-4 gap-2">
        @for (s of steps; track s.key; let i = $index) {
          <li [attr.aria-current]="i === step() ? 'step' : null">
            <button
              type="button"
              class="focus-visible:ring-ring/50 flex w-full min-w-0 flex-col items-start gap-1.5 rounded-md text-left text-xs outline-none focus-visible:ring-2 disabled:cursor-default max-sm:min-h-6 max-sm:justify-center sm:text-sm"
              [disabled]="i > step()"
              (click)="goTo(i)"
            >
              <span class="h-1 w-full rounded-full" [class]="i <= step() ? 'bg-foreground' : 'bg-muted'"></span>
              <!-- No celular os quatro rótulos não cabem lado a lado: ficam só para o leitor de tela e o título abaixo diz o passo. -->
              <span class="flex items-center gap-1 max-sm:sr-only" [class]="i === step() ? 'text-foreground font-medium' : 'text-muted-foreground'">
                @if (i < step()) {
                  <ng-icon name="lucideCheck" aria-hidden="true" />
                }
                <span class="sr-only">Passo {{ i + 1 }}: </span>{{ s.label }}
                @if (i < step()) {
                  <span class="sr-only">(concluído)</span>
                }
              </span>
            </button>
          </li>
        }
      </ol>
      <p class="text-muted-foreground mt-2 text-xs sm:hidden" aria-hidden="true">Passo {{ step() + 1 }} de {{ steps.length }}</p>
    </nav>

    <form class="flex flex-col gap-5" novalidate (submit)="next($event)">
      <h2 #stepHeading tabindex="-1" class="text-lg font-semibold outline-none">{{ steps[step()].label }}</h2>

      @switch (step()) {
        @case (0) {
          <app-settings-card title="Identificação">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-field label="Nome do projeto">
                <input hlmInput id="n-name" autocomplete="off" placeholder="Abrigo Patas do Sol" [formField]="form.name" />
              </app-field>
              <app-field label="Identificador" hint="Aparece nas URLs e nos webhooks. Não muda depois.">
                <input hlmInput id="n-slug" class="font-mono" autocomplete="off" spellcheck="false" [formField]="form.slug" (input)="slugEdited($event)" />
              </app-field>
            </div>
          </app-settings-card>
          <app-settings-card title="Região e tipo">
            <fieldset>
              <legend class="mb-2 text-sm font-medium">Região da doação</legend>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                @for (r of regions; track r.value) {
                  <label class="has-checked:border-foreground has-checked:bg-muted/50 has-focus-visible:ring-ring/50 flex cursor-pointer gap-3 rounded-lg border p-3 has-focus-visible:ring-3">
                    <input type="radio" name="n-region" class="accent-foreground mt-0.5" [checked]="model().region === r.value" (change)="setRegion(r.value)" />
                    <span class="flex flex-col">
                      <span class="text-sm font-medium">{{ r.label }}</span>
                      <span class="text-muted-foreground text-xs">{{ r.description }}</span>
                    </span>
                  </label>
                }
              </div>
            </fieldset>
            @if (model().region === 'br') {
              <fieldset>
                <legend class="mb-2 text-sm font-medium">Tipo de projeto</legend>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  @for (k of kinds; track k.value) {
                    <label class="has-checked:border-foreground has-checked:bg-muted/50 has-focus-visible:ring-ring/50 flex cursor-pointer gap-3 rounded-lg border p-3 has-focus-visible:ring-3">
                      <input type="radio" name="n-kind" class="accent-foreground mt-0.5" [checked]="model().kind === k.value" (change)="form.kind().value.set(k.value)" />
                      <span class="flex flex-col">
                        <span class="text-sm font-medium">{{ k.label }}</span>
                        <span class="text-muted-foreground text-xs">{{ k.description }}</span>
                      </span>
                    </label>
                  }
                </div>
              </fieldset>
            }
            <app-field label="Fuso do dashboard na Utmify" hint="Mesmo fuso da conta de anúncio.">
              <select id="n-tz" [class]="selectClass" [formField]="form.timezone">
                @for (o of timezones; track o.value) {
                  <option [value]="'' + o.value">{{ o.label }}</option>
                }
              </select>
            </app-field>
          </app-settings-card>
        }
        @case (1) {
          @if (model().region === 'us') {
            <app-settings-card title="GiveWP (cartão, USD)">
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <app-field label="Formulário GiveWP — avulso" [optional]="true"><input hlmInput id="n-gw" [formField]="form.givewpFormId" /></app-field>
                <app-field label="Formulário GiveWP — mensal" [optional]="true"><input hlmInput id="n-gwm" [formField]="form.givewpMonthlyFormId" /></app-field>
                <app-field label="Página de agradecimento" [optional]="true">
                  <input hlmInput id="n-ty" type="url" placeholder="https://exemplo.org/obrigado" [formField]="form.donationThankYouUrl" />
                </app-field>
              </div>
            </app-settings-card>
          } @else {
            <app-settings-card title="Gateway">
              <fieldset>
                <legend class="sr-only">Gateway</legend>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  @for (p of providers; track p.value) {
                    <label class="has-checked:border-foreground has-checked:bg-muted/50 has-focus-visible:ring-ring/50 flex cursor-pointer gap-3 rounded-lg border p-3 has-focus-visible:ring-3">
                      <input type="radio" name="n-provider" class="accent-foreground mt-0.5" [checked]="model().provider === p.value" (change)="form.provider().value.set(p.value)" />
                      <span class="flex flex-col">
                        <span class="text-sm font-medium">{{ p.label }}</span>
                        <span class="text-muted-foreground text-xs">{{ p.description }}</span>
                      </span>
                    </label>
                  }
                </div>
              </fieldset>
              <app-field label="Segredo do webhook InfoPago" [optional]="true" hint="Valida o webhook do Pix direto. Pode ser definido depois.">
                <input hlmInput id="n-secret" class="font-mono" autocomplete="off" spellcheck="false" [formField]="form.webhookSecret" />
              </app-field>
            </app-settings-card>
            <app-settings-card title="Chaves Pix" description="Uma por linha.">
              <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <app-field label="Chaves da conta InfoPago" [optional]="true">
                  <textarea id="n-keys" rows="3" [class]="textareaClass" [formField]="form.transfeeraPixKeys"></textarea>
                </app-field>
                @if (model().provider === 'woovi') {
                  <app-field label="Chaves estáticas da Woovi" [optional]="true">
                    <textarea id="n-wkeys" rows="3" [class]="textareaClass" [formField]="form.wooviPixKeys"></textarea>
                  </app-field>
                }
              </div>
            </app-settings-card>
          }
        }
        @case (2) {
          <app-settings-card title="Envios">
            <app-switch-row labelId="n-utmify" label="Enviar para a Utmify">
              <hlm-switch [formField]="form.utmifyEnabled" aria-labelledby="n-utmify" />
            </app-switch-row>
            <app-switch-row labelId="n-capi" label="Enviar para a Meta (API de Conversões)">
              <hlm-switch [formField]="form.capiEnabled" aria-labelledby="n-capi" />
            </app-switch-row>
            @if (model().region === 'br') {
              <app-switch-row labelId="n-direct" label="Pix direto" description="Registra (e envia) Pix feitos direto nas chaves do projeto.">
                <hlm-switch [formField]="form.directDonationEnabled" aria-labelledby="n-direct" aria-describedby="n-direct-desc" />
              </app-switch-row>
              <app-switch-row labelId="n-fn" label="Identificar também pelo nome (estimado)" description="Quando o Pix chega sem lead_id.">
                <hlm-switch [formField]="form.firstNameFallbackEnabled" aria-labelledby="n-fn" aria-describedby="n-fn-desc" />
              </app-switch-row>
            }
          </app-settings-card>
          <app-settings-card title="Padrão do projeto" description="Os cenários herdam daqui. Crie antes o token em Tokens Utmify e os pixels em Pixels Meta.">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-field label="Token da Utmify">
                <select id="n-token" [class]="selectClass" [formField]="form.utmifyTokenId">
                  <option value="">— nenhum —</option>
                  @for (t of activeTokens(); track t.id) {
                    <option [value]="'' + t.id">{{ t.label }} ({{ t.tokenPreview }})</option>
                  }
                </select>
              </app-field>
              <app-field label="Grupo de pixels (Meta)">
                <select id="n-pixel" [class]="selectClass" [formField]="form.leadMatchPixelKey">
                  <option value="">Chave própria ({{ funnelKey() || '—' }})</option>
                  @for (g of pixelGroups(); track g) {
                    <option [value]="g">{{ g }}</option>
                  }
                </select>
              </app-field>
              <app-field label="Plataforma na Utmify" [optional]="true">
                <input hlmInput id="n-platform" placeholder="SOS Animal Help" [formField]="form.utmifyPlatform" />
                <app-inherited fieldExtra [resolved]="project().platform" />
              </app-field>
              <app-field label="Nome base do produto" [optional]="true">
                <input hlmInput id="n-label" placeholder="SOS" [formField]="form.productLabel" />
                <app-inherited fieldExtra [resolved]="project().label" />
              </app-field>
              <app-field label="Código do produto / content ID" [optional]="true">
                <input hlmInput id="n-code" [formField]="form.productCode" />
              </app-field>
            </div>
            <p class="text-muted-foreground text-sm">Na Utmify: <span class="text-foreground font-mono text-xs">{{ preview() }}</span></p>
          </app-settings-card>
        }
        @case (3) {
          <app-settings-card title="Confira antes de criar">
            <dl class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
              @for (row of review(); track row[0]) {
                <dt class="text-muted-foreground">{{ row[0] }}</dt>
                <dd class="min-w-0 break-words">{{ row[1] }}</dd>
              }
            </dl>
          </app-settings-card>
          <p class="text-muted-foreground text-sm">Depois de criar, abrimos <strong class="text-foreground font-medium">Pagamentos</strong> com as URLs de webhook para cadastrar no gateway.</p>
        }
      }

      <div class="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <button hlmBtn variant="ghost" type="button" [class.invisible]="step() === 0" (click)="back()"><ng-icon name="lucideArrowLeft" /> Voltar</button>
        <button hlmBtn type="submit" [disabled]="creating()">
          @if (creating()) {
            <hlm-spinner class="size-4" aria-hidden="true" /> Criando…
          } @else if (step() === steps.length - 1) {
            <ng-icon name="lucideCheck" /> Criar projeto
          } @else {
            Continuar <ng-icon name="lucideArrowRight" />
          }
        </button>
      </div>
    </form>
  `,
})
export class NewProjectPage implements HasUnsavedChanges {
  private readonly api = inject(FunnelsApi);
  private readonly integrations = inject(IntegrationsApi);
  private readonly projects = inject(ProjectsStore);
  private readonly router = inject(Router);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('stepHeading');

  protected readonly steps = STEPS;
  protected readonly regions = [
    { value: 'br' as const, label: 'Brasil', description: 'Pix (InfoPago, Woovi ou Iugu), em reais.' },
    { value: 'us' as const, label: 'Exterior (EUA)', description: 'Cartão pelo GiveWP, em dólares.' },
  ];
  protected readonly kinds = [
    { value: 'full' as const, label: 'Completo', description: 'Checkout, Pix direto e envios para Utmify e Meta.' },
    { value: 'infopago_storage' as const, label: 'Simples', description: 'Só armazena os Pix recebidos nas chaves; envio pela conferência manual.' },
  ];
  protected readonly providers = PROVIDERS;
  protected readonly timezones = DASHBOARD_TZ_OPTIONS;
  protected readonly selectClass = SELECT_CLASS;
  protected readonly textareaClass = TEXTAREA_CLASS;

  protected readonly step = signal(0);
  protected readonly creating = signal(false);
  private created = false;
  private slugTouched = false;

  protected readonly model = signal<NewProjectModel>({
    name: '',
    slug: '',
    region: 'br',
    kind: 'full',
    timezone: '-3',
    provider: 'infopago',
    webhookSecret: '',
    transfeeraPixKeys: '',
    wooviPixKeys: '',
    givewpFormId: '',
    givewpMonthlyFormId: '',
    donationThankYouUrl: '',
    utmifyEnabled: true,
    capiEnabled: true,
    utmifyTokenId: '',
    utmifyPlatform: '',
    productLabel: '',
    productCode: '01',
    leadMatchPixelKey: '',
    directDonationEnabled: true,
    firstNameFallbackEnabled: false,
  });

  protected readonly form = form(this.model, (p) => {
    required(p.name, { message: 'Informe o nome do projeto.' });
    maxLength(p.name, 120, { message: 'Use até 120 caracteres.' });
    validate(p.slug, ({ value }) => {
      const issue = slugIssue(value());
      if (issue) return { kind: 'slug', message: issue };
      if (this.projects.bySlug(value())) return { kind: 'taken', message: 'Já existe um projeto com esse identificador.' };
      return undefined;
    });
    maxLength(p.webhookSecret, 255, { message: 'Use até 255 caracteres.' });
    maxLength(p.givewpFormId, 32, { message: 'Use até 32 caracteres.' });
    maxLength(p.givewpMonthlyFormId, 32, { message: 'Use até 32 caracteres.' });
    pattern(p.donationThankYouUrl, URL_PATTERN, { message: 'Use um link completo, começando com https://' });
    maxLength(p.utmifyPlatform, 120, { message: 'Use até 120 caracteres.' });
    maxLength(p.productLabel, 80, { message: 'Use até 80 caracteres.' });
    maxLength(p.productCode, 64, { message: 'Use até 64 caracteres.' });
  });

  private readonly tokens = toSignal(this.integrations.utmifyTokens().pipe(catchError(() => of([]))), { initialValue: [] });
  private readonly routes = toSignal(this.integrations.pixelRoutes().pipe(catchError(() => of([]))), { initialValue: [] });
  protected readonly activeTokens = computed(() => this.tokens().filter((t) => t.isActive));
  protected readonly pixelGroups = computed(() => [...new Set(this.routes().map((r) => r.funnel))].sort());

  protected readonly funnelKey = computed(() => (this.model().slug ? funnelKeyFor(this.model().slug) : ''));
  protected readonly project = computed(() =>
    resolveProject({ name: this.model().name, funnelKey: this.funnelKey(), utmifyPlatform: this.model().utmifyPlatform, productLabel: this.model().productLabel }),
  );
  protected readonly preview = computed(() => productPreview(this.project().label.value, null, this.model().region === 'us' ? 'USD' : 'BRL'));

  protected readonly review = computed<[string, string][]>(() => {
    const m = this.model();
    const us = m.region === 'us';
    const yes = (b: boolean) => (b ? 'Sim' : 'Não');
    const rows: [string, string][] = [
      ['Nome', m.name],
      ['Identificador', m.slug],
      ['Chave interna · TXID', `${this.funnelKey()} · ${txidMarkerFor(m.slug)}`],
      ['Tabela de registros', icTableFor(m.slug)],
      ['Região', us ? 'Exterior (GiveWP, USD)' : 'Brasil (Pix)'],
      ['Tipo', m.kind === 'full' ? 'Completo' : 'Simples (só armazenar)'],
      ['Fuso da Utmify', timezoneLabel(Number(m.timezone))],
      ['Meio de pagamento', providerLabel({ webhookProvider: m.provider, donationRegionUs: us })],
    ];
    if (!us) {
      rows.push(['Segredo do webhook', m.webhookSecret.trim() ? 'definido' : 'não definido']);
      rows.push(['Chaves Pix', String(pixKeyList(normalizePixKeys(m.transfeeraPixKeys)).length + pixKeyList(normalizePixKeys(m.wooviPixKeys)).length)]);
      rows.push(['Pix direto', yes(m.directDonationEnabled)]);
    }
    rows.push(['Envia para Utmify · Meta', `${yes(m.utmifyEnabled)} · ${yes(m.capiEnabled)}`]);
    rows.push(['Token da Utmify', tokenText(this.tokens(), m.utmifyTokenId)]);
    rows.push(['Grupo de pixels', m.leadMatchPixelKey || `${this.funnelKey()} (chave própria)`]);
    rows.push(['Produto na Utmify', this.preview()]);
    return rows;
  });

  constructor() {
    trackUnsavedChanges(this);
    // O identificador acompanha o nome até a pessoa editá-lo.
    effect(() => {
      const name = this.model().name;
      if (!this.slugTouched) untracked(() => this.form.slug().value.set(slugify(name)));
    });
  }

  protected slugEdited(event: Event): void {
    this.slugTouched = true;
    const el = event.target as HTMLInputElement;
    const clean = el.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40);
    if (clean !== el.value) {
      el.value = clean;
      this.form.slug().value.set(clean);
    }
  }

  protected setRegion(region: 'br' | 'us'): void {
    this.form.region().value.set(region);
    if (region === 'us') this.form.kind().value.set('full');
  }

  protected goTo(i: number): void {
    if (i <= this.step()) this.showStep(i);
  }

  protected back(): void {
    this.showStep(Math.max(0, this.step() - 1));
  }

  protected async next(event: Event): Promise<void> {
    event.preventDefault();
    const fields = STEP_FIELDS[this.step()];
    fields.forEach((k) => this.form[k]().markAsTouched());
    const invalid = fields.find((k) => this.form[k]().invalid());
    if (invalid) {
      this.form[invalid]().focusBoundControl();
      return;
    }
    if (this.step() < STEPS.length - 1) {
      this.showStep(this.step() + 1);
      return;
    }
    await this.create();
  }

  private showStep(i: number): void {
    this.step.set(i);
    setTimeout(() => this.heading()?.nativeElement.focus());
  }

  private async create(): Promise<void> {
    const m = this.model();
    const us = m.region === 'us';
    const br = <T,>(v: T): T | null => (us ? null : v);
    const payload: CreateFunnelPayload = {
      name: m.name.trim(),
      slug: m.slug,
      isActive: true,
      kind: m.kind,
      donationRegionUs: us,
      infopagoAccount: 'sos_animal_help',
      utmifyDashboardTimezone: Number(m.timezone),
      webhookSecret: br(textOrNull(m.webhookSecret)),
      webhookProvider: us ? 'infopago' : m.provider,
      transfeeraPixKey: null,
      transfeeraPixKeys: br(normalizePixKeys(m.transfeeraPixKeys)),
      wooviPixKey: null,
      wooviPixKeys: m.provider === 'woovi' ? br(normalizePixKeys(m.wooviPixKeys)) : null,
      givewpFormId: textOrNull(m.givewpFormId),
      givewpMonthlyFormId: textOrNull(m.givewpMonthlyFormId),
      donationThankYouUrl: us ? textOrNull(m.donationThankYouUrl) : null,
      utmifyEnabled: m.utmifyEnabled,
      capiEnabled: m.capiEnabled,
      utmifyTokenId: idOrNull(m.utmifyTokenId),
      utmifyPlatform: textOrNull(m.utmifyPlatform),
      productLabel: textOrNull(m.productLabel),
      productCode: textOrNull(m.productCode),
      leadMatchPixelKey: textOrNull(m.leadMatchPixelKey),
      leadMatchProductSuffix: null,
      firstNameFallbackEnabled: !us && m.firstNameFallbackEnabled,
      firstNameFallbackPixelKey: null,
      firstNameFallbackUtmifyTokenId: null,
      firstNameFallbackUtmifyPlatform: null,
      firstNameFallbackProductLabel: null,
      firstNameFallbackProductCode: null,
      firstNameFallbackProductSuffix: null,
      directDonationEnabled: !us && m.directDonationEnabled,
      directDonationUtmifyTokenId: null,
      directDonationUtmifyPlatform: null,
      directDonationProductLabel: null,
      directDonationProductCode: null,
      directDonationProductSuffix: 'Pix Direto',
      directDonationTrackingLabel: null,
      directDonationUtmifyEnabled: true,
      directDonationCapiEnabled: false,
      wooviDirectDonationEnabled: !us && m.provider === 'woovi',
      wooviDirectDonationUtmifyEnabled: true,
      wooviDirectDonationCapiEnabled: false,
      recurringUtmifyEnabled: true,
      recurringCapiEnabled: true,
    };
    this.creating.set(true);
    try {
      const funnel = await firstValueFrom(this.api.create(payload));
      this.created = true;
      this.projects.upsert(funnel);
      toast.success(`Projeto "${funnel.name}" criado`);
      await this.router.navigate(['/p', funnel.slug, 'configuracoes', 'pagamentos'], { queryParams: { novo: 1 } });
    } catch (err) {
      const e = toApiError(err);
      toast.error(e.message);
      if (e.code === 'conflict') this.showStep(0);
    } finally {
      this.creating.set(false);
    }
  }

  hasUnsavedChanges(): boolean {
    return !this.created && !!(this.model().name.trim() || this.model().slug);
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }
}
