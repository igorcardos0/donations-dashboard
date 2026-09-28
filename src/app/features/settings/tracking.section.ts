import { Component, computed } from '@angular/core';
import { type FieldTree, FormField, form, maxLength } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import type { Funnel, UpdateFunnelPayload } from '@core/models';
import { idOrNull, normalizePixelKey, textOrNull } from '@domain/project-settings';
import {
  SCENARIOS,
  type ScenarioDef,
  type TrackField,
  type TrackingValues,
  productPreview,
  resolveProject,
  resolveScenario,
  scenarioFlagKeys,
  scenarioKey,
  scenariosFor,
  sourceLabel,
} from '@domain/tracking';
import { SaveBar } from './save-bar';
import { SectionForm } from './section-form';
import { SETTINGS_UI } from './settings-ui';
import { TrackingFields, tokenText } from './tracking-fields';

interface TrackingModel {
  text: Record<string, string>;
  flags: Record<string, boolean>;
}

const PROJECT_FIELDS: TrackField[] = ['token', 'platform', 'label', 'code'];
const PROJECT_KEYS: Partial<Record<TrackField, keyof Funnel>> = {
  token: 'utmifyTokenId',
  platform: 'utmifyPlatform',
  label: 'productLabel',
  code: 'productCode',
};
const MAX: Record<TrackField, number> = { token: 12, platform: 120, label: 80, code: 64, suffix: 80, tracking: 120, pixel: 64 };

/** Todas as colunas de texto editadas aqui, com o campo a que correspondem. */
const TEXT_KEYS: [string, TrackField][] = [
  ...Object.entries(PROJECT_KEYS).map(([f, k]) => [k as string, f as TrackField] as [string, TrackField]),
  ...SCENARIOS.flatMap((s) => s.fields.map((f) => [scenarioKey(s, f) as string, f] as [string, TrackField])),
];
const FLAG_KEYS: string[] = [
  'utmifyEnabled',
  'capiEnabled',
  'firstNameFallbackEnabled',
  ...SCENARIOS.flatMap((s) => [...Object.values(scenarioFlagKeys(s)), ...(s.enabledKey ? [s.enabledKey] : [])] as string[]),
];

@Component({
  selector: 'app-settings-tracking',
  imports: [FormField, HlmSwitch, RouterLink, SaveBar, TrackingFields, SETTINGS_UI],
  template: `
    <form id="settings-tracking" class="flex flex-col gap-5" novalidate (submit)="save($event)">
      <p class="text-muted-foreground text-sm">
        Cada nível herda do anterior: <strong class="text-foreground font-medium">padrão do projeto → cenário → página</strong>. Campo vazio herda; o valor
        efetivo aparece embaixo de cada campo. Para ajustes por página ou domínio, veja
        <a routerLink="paginas" class="text-foreground underline underline-offset-2">Por página</a> e
        <a routerLink="dominios" class="text-foreground underline underline-offset-2">Por domínio</a>.
      </p>
      <fieldset class="contents" [disabled]="!store.canEdit()">
        <app-settings-card title="Envios do projeto" description="Chave geral: desligada, nada é enviado em nenhum cenário.">
          <app-switch-row labelId="t-utmify" label="Enviar para a Utmify" description="Vendas aprovadas com UTMs, para o relatório de campanhas.">
            <hlm-switch [formField]="form.flags['utmifyEnabled']" aria-labelledby="t-utmify" aria-describedby="t-utmify-desc" />
          </app-switch-row>
          <app-switch-row labelId="t-capi" label="Enviar para a Meta (API de Conversões)" description="Evento de compra para os pixels do projeto.">
            <hlm-switch [formField]="form.flags['capiEnabled']" aria-labelledby="t-capi" aria-describedby="t-capi-desc" />
          </app-switch-row>
        </app-settings-card>

        <app-settings-card title="Padrão do projeto" description="Vale para todos os cenários que não definirem o próprio valor.">
          <app-tracking-fields
            [text]="form.text"
            [fields]="projectFields"
            [keys]="projectKeys"
            [resolved]="project()"
            [tokens]="store.tokens()"
            [pixelGroups]="store.pixelGroups()"
            idPrefix="t-project-"
            emptyLabel="— nenhum —"
          />
          <p class="text-muted-foreground text-xs">
            Grupo de pixels padrão: <span class="font-mono">{{ funnel().funnelKey }}</span> (chave própria do projeto).
          </p>
        </app-settings-card>

        @for (s of scenarios(); track s.key) {
          <section
            class="bg-card text-card-foreground ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1"
            [attr.aria-labelledby]="'t-sc-' + s.key"
            [class.opacity-75]="!scenarioOn(s)"
          >
            <div class="flex items-start justify-between gap-4">
              <div class="min-w-0">
                <h2 class="text-base font-semibold" [id]="'t-sc-' + s.key">Cenário: {{ s.title }}</h2>
                <p class="text-muted-foreground mt-0.5 text-sm">{{ s.description }}</p>
              </div>
              @if (s.enabledKey) {
                <div class="flex shrink-0 items-center gap-2">
                  <span class="text-muted-foreground text-xs" [id]="'t-on-' + s.key">{{ scenarioOn(s) ? 'Ativo' : 'Desligado' }}</span>
                  <hlm-switch [formField]="flag(s.enabledKey)" [aria-label]="'Ativar cenário ' + s.title" />
                </div>
              }
            </div>

            @if (s.key === 'checkout') {
              <app-switch-row
                labelId="t-firstname"
                label="Identificar também pelo nome (estimado)"
                description="Quando o Pix chega sem lead_id, tenta casar pelo primeiro nome. Usa as mesmas configurações do checkout."
              >
                <hlm-switch [formField]="form.flags['firstNameFallbackEnabled']" aria-labelledby="t-firstname" aria-describedby="t-firstname-desc" />
              </app-switch-row>
            }

            <div class="flex flex-wrap gap-x-6 gap-y-2">
              <label class="flex items-center gap-2 text-sm">
                <hlm-switch [formField]="flag(flags(s).utmify)" [aria-label]="'Enviar ' + s.title + ' para a Utmify'" />
                Utmify
              </label>
              <label class="flex items-center gap-2 text-sm">
                <hlm-switch [formField]="flag(flags(s).capi)" [aria-label]="'Enviar ' + s.title + ' para a Meta'" />
                Meta
              </label>
            </div>

            @let r = resolved()[s.key];
            <dl class="bg-muted/40 grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-lg border p-3 text-sm sm:grid-cols-[auto_1fr]">
              <dt class="text-muted-foreground">Produto na Utmify</dt>
              <dd class="font-mono text-xs sm:text-sm">{{ preview(r.label.value, r.suffix.value) }}</dd>
              <dt class="text-muted-foreground">Token · plataforma</dt>
              <dd>{{ tokenLabel(r.token.value) }} · {{ r.platform.value }}</dd>
              <dt class="text-muted-foreground">Pixels (Meta)</dt>
              <dd>
                <span class="font-mono">{{ r.pixel.value }}</span>
                <span class="text-muted-foreground text-xs"> · {{ sourceText(r.pixel.source) }}</span>
              </dd>
              @if (!masterOn()) {
                <dd class="text-status-serious-text sm:col-span-2">Os envios do projeto estão desligados: nada deste cenário é enviado.</dd>
              }
            </dl>

            <details class="group" [open]="hasOwn(s)">
              <summary class="text-muted-foreground hover:text-foreground cursor-pointer text-sm font-medium select-none">
                Personalizar este cenário
                @if (ownCount(s); as n) {
                  <span class="bg-muted text-foreground ms-1 rounded-full px-1.5 text-xs">{{ n }} {{ n === 1 ? 'campo próprio' : 'campos próprios' }}</span>
                }
              </summary>
              <app-tracking-fields
                class="mt-4"
                [text]="form.text"
                [fields]="s.fields"
                [keys]="keysOf(s)"
                [resolved]="r"
                [tokens]="store.tokens()"
                [pixelGroups]="store.pixelGroups()"
                [idPrefix]="'t-' + s.key + '-'"
              />
            </details>
          </section>
        }
      </fieldset>
      @if (store.canEdit()) {
        <app-save-bar [dirty]="dirty()" [saving]="saving()" (discard)="discard()" />
      }
    </form>
  `,
})
export class TrackingSection extends SectionForm<TrackingModel> {
  protected readonly projectFields = PROJECT_FIELDS;
  protected readonly projectKeys = PROJECT_KEYS as Partial<Record<TrackField, string>>;

  protected readonly form = form(this.model, (p) => {
    for (const [key, field] of TEXT_KEYS) {
      maxLength(p.text[key], MAX[field], { message: `Use até ${MAX[field]} caracteres.` });
    }
  });

  protected readonly scenarios = computed(() => scenariosFor(this.funnel()));
  protected readonly masterOn = computed(() => this.model().flags['utmifyEnabled'] || this.model().flags['capiEnabled']);

  /** O formulário como o backend veria (para a herança ao vivo). */
  private readonly values = computed<TrackingValues>(() => {
    const f = this.funnel();
    const m = this.model();
    const v: Record<string, unknown> = { name: f.name, funnelKey: f.funnelKey, ...m.flags };
    for (const [key, field] of TEXT_KEYS) v[key] = field === 'token' ? idOrNull(m.text[key]) : m.text[key];
    return v as TrackingValues;
  });
  protected readonly project = computed(() => resolveProject(this.values()));
  protected readonly resolved = computed(
    () => Object.fromEntries(SCENARIOS.map((s) => [s.key, resolveScenario(this.values(), s.key)])) as Record<string, ReturnType<typeof resolveScenario>>,
  );

  protected keysOf(s: ScenarioDef): Partial<Record<TrackField, string>> {
    return Object.fromEntries(s.fields.map((f) => [f, scenarioKey(s, f)]));
  }

  protected flag(key: string): FieldTree<boolean> {
    return this.form.flags[key];
  }

  protected flags(s: ScenarioDef): { utmify: string; capi: string } {
    return scenarioFlagKeys(s) as { utmify: string; capi: string };
  }

  protected scenarioOn(s: ScenarioDef): boolean {
    return !s.enabledKey || this.model().flags[s.enabledKey];
  }

  protected ownCount(s: ScenarioDef): number {
    return s.fields.filter((f) => this.model().text[scenarioKey(s, f)].trim()).length;
  }

  /** Abre "Personalizar" quando já há algo próprio salvo (calculado do salvo, para não fechar enquanto digita). */
  protected hasOwn(s: ScenarioDef): boolean {
    const f = this.funnel();
    return s.fields.some((field) => f[scenarioKey(s, field)] != null && f[scenarioKey(s, field)] !== '');
  }

  protected preview(label: unknown, suffix: unknown): string {
    return productPreview(label, suffix, this.funnel().donationRegionUs ? 'USD' : 'BRL');
  }

  protected tokenLabel(id: string | number | null): string {
    return tokenText(this.store.tokens(), id);
  }

  protected sourceText = sourceLabel;

  protected toModel(f: Funnel): TrackingModel {
    const text: Record<string, string> = {};
    for (const [key] of TEXT_KEYS) {
      const v = f[key as keyof Funnel];
      text[key] = v == null ? '' : String(v);
    }
    const flags: Record<string, boolean> = {};
    for (const key of FLAG_KEYS) flags[key] = !!f[key as keyof Funnel];
    return { text, flags };
  }

  protected toPayload(m: TrackingModel): UpdateFunnelPayload {
    const out: Record<string, unknown> = { ...m.flags };
    for (const [key, field] of TEXT_KEYS) {
      out[key] = field === 'token' ? idOrNull(m.text[key]) : field === 'pixel' ? textOrNull(m.text[key]) && normalizePixelKey(m.text[key]) : textOrNull(m.text[key]);
    }
    return out as UpdateFunnelPayload;
  }
}
