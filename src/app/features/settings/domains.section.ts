import { Component, computed, inject, signal } from '@angular/core';
import { FormField, applyEach, form, maxLength, submit } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock, lucideGlobe, lucidePlus } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { firstValueFrom } from 'rxjs';
import type { DomainConfig } from '@core/models';
import { FunnelsApi } from '@core/api-services/funnels.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { type HasUnsavedChanges, trackUnsavedChanges } from '@core/state/unsaved-changes';
import { idOrNull, normalizePixelKey, textOrNull } from '@domain/project-settings';
import { type TrackField, emptyDomainConfig, mergeDomainConfigs, normalizeDomain, resolveDomain } from '@domain/tracking';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { SaveBar } from './save-bar';
import { SETTINGS_UI } from './settings-ui';
import { SettingsStore } from './settings.store';
import { TrackingFields } from './tracking-fields';

interface DomainRow {
  domain: string;
  utmifyEnabled: boolean;
  capiEnabled: boolean;
  text: Record<string, string>;
}

const FIELDS: TrackField[] = ['token', 'platform', 'label', 'code', 'suffix', 'pixel'];
const KEYS = Object.fromEntries(FIELDS.map((f) => [f, f])) as Partial<Record<TrackField, string>>;
const MAX: Record<string, number> = { token: 12, platform: 120, label: 80, code: 64, suffix: 80, pixel: 64 };

function toRow(c: DomainConfig): DomainRow {
  const s = (v: string | number | null) => (v == null ? '' : String(v));
  return {
    domain: c.domain,
    utmifyEnabled: c.utmifyEnabled,
    capiEnabled: c.capiEnabled,
    text: { token: s(c.utmifyTokenId), platform: s(c.utmifyPlatform), label: s(c.productLabel), code: s(c.productCode), suffix: s(c.productSuffix), pixel: s(c.pixelKey) },
  };
}

function toConfig(r: DomainRow): DomainConfig {
  return {
    domain: r.domain,
    utmifyEnabled: r.utmifyEnabled,
    capiEnabled: r.capiEnabled,
    utmifyTokenId: idOrNull(r.text['token']),
    utmifyPlatform: textOrNull(r.text['platform']),
    productLabel: textOrNull(r.text['label']),
    productCode: textOrNull(r.text['code']),
    productSuffix: textOrNull(r.text['suffix']),
    pixelKey: textOrNull(r.text['pixel']) && normalizePixelKey(r.text['pixel']),
  };
}

/** Envio por domínio: usado pelo "Enviar" da conferência manual em Doações. */
@Component({
  selector: 'app-settings-domains',
  imports: [FormField, HlmButton, HlmInput, HlmSkeleton, HlmSwitch, NgIcon, EmptyState, ErrorState, SaveBar, TrackingFields, SETTINGS_UI],
  providers: [provideIcons({ lucideLock, lucideGlobe, lucidePlus })],
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  template: `
    <form id="settings-domains" class="flex flex-col gap-5" novalidate (submit)="save($event)">
      <p class="text-muted-foreground text-sm">
        Usado pelo botão <strong class="text-foreground font-medium">Enviar</strong> da conferência manual (Doações): o registro é enviado com a configuração do
        domínio da página em que a doação começou. Aqui não há herança do projeto — campo vazio usa o padrão fixo indicado.
      </p>

      @if (!store.canEdit()) {
        <div class="rounded-xl border">
          <app-empty-state icon="lucideLock" title="Sem permissão para ver" description="As configurações por domínio só aparecem para quem pode editar projetos." />
        </div>
      } @else if (status() === 'error') {
        <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
      } @else if (status() === 'loading') {
        <hlm-skeleton class="h-48 w-full rounded-xl" />
      } @else {
        <fieldset class="contents" [disabled]="!store.canEdit()">
          @if (store.canEdit()) {
            <div class="flex flex-wrap items-end gap-2">
              <label class="flex min-w-[14rem] flex-1 flex-col gap-1.5 sm:max-w-sm">
                <span class="text-sm font-medium">Adicionar domínio</span>
                <input hlmInput placeholder="doe.projeto.org" [value]="newDomain()" (input)="newDomain.set($any($event.target).value)" (keydown.enter)="add($event)" />
              </label>
              <button hlmBtn variant="outline" type="button" [disabled]="!newDomain().trim()" (click)="add($event)"><ng-icon name="lucidePlus" /> Adicionar</button>
            </div>
          }

          @if (!model().length) {
            <div class="rounded-xl border">
              <app-empty-state icon="lucideGlobe" title="Nenhum domínio ainda" description="Os domínios aparecem aqui quando recebem doações de campanha, ou adicione um acima." />
            </div>
          }

          @for (row of form; track row.domain().value(); let i = $index) {
            <app-settings-card [title]="row.domain().value()">
              <div class="flex flex-wrap gap-x-6 gap-y-2">
                <label class="flex items-center gap-2 text-sm">
                  <hlm-switch [formField]="row.utmifyEnabled" [aria-label]="'Enviar ' + row.domain().value() + ' para a Utmify'" /> Utmify
                </label>
                <label class="flex items-center gap-2 text-sm">
                  <hlm-switch [formField]="row.capiEnabled" [aria-label]="'Enviar ' + row.domain().value() + ' para a Meta'" /> Meta
                </label>
                @if (!row.utmifyEnabled().value() && !row.capiEnabled().value()) {
                  <span class="text-muted-foreground text-xs self-center">Nada é enviado por este domínio.</span>
                }
              </div>
              <app-tracking-fields
                [text]="row.text"
                [fields]="fields"
                [keys]="keys"
                [resolved]="resolvedAt(i)"
                [tokens]="store.tokens()"
                [pixelGroups]="store.pixelGroups()"
                [idPrefix]="'d-' + i + '-'"
                emptyLabel="— padrão —"
              />
            </app-settings-card>
          }
        </fieldset>
        @if (store.canEdit()) {
          <app-save-bar [dirty]="dirty()" [saving]="saving()" label="Salvar domínios" (discard)="discard()" />
        }
      }
    </form>
  `,
})
export class DomainsSection implements HasUnsavedChanges {
  protected readonly store = inject(SettingsStore);
  private readonly api = inject(FunnelsApi);

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<ApiError | null>(null);
  private readonly saved = signal<DomainRow[]>([]);
  protected readonly model = signal<DomainRow[]>([]);
  protected readonly form = form(this.model, (rows) =>
    applyEach(rows, (row) => {
      for (const k of FIELDS) maxLength(row.text[k], MAX[k], { message: `Use até ${MAX[k]} caracteres.` });
    }),
  );
  protected readonly dirty = computed(() => JSON.stringify(this.model().map(toConfig)) !== JSON.stringify(this.saved().map(toConfig)));
  protected readonly saving = signal(false);
  protected readonly newDomain = signal('');
  protected readonly fields = FIELDS;
  protected readonly keys = KEYS;

  constructor() {
    trackUnsavedChanges(this);
    // No backend, até a leitura destas configurações exige abrigos.edit.
    if (this.store.canEdit()) void this.load();
  }

  async load(): Promise<void> {
    const slug = this.store.funnel()!.slug;
    this.status.set('loading');
    try {
      const [discovered, saved] = await Promise.all([firstValueFrom(this.api.campaignDomains(slug)), firstValueFrom(this.api.domainConfigs(slug))]);
      const rows = mergeDomainConfigs(discovered, saved).map(toRow);
      this.saved.set(rows);
      this.model.set(structuredClone(rows));
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  protected resolvedAt(i: number) {
    const row = this.model()[i];
    return resolveDomain(row?.text ?? {}, this.store.funnel()!);
  }

  protected add(event: Event): void {
    event.preventDefault();
    const domain = normalizeDomain(this.newDomain());
    if (!domain) return;
    if (this.model().some((r) => r.domain === domain)) {
      toast.info('Esse domínio já está na lista.');
    } else {
      this.model.update((rows) => [...rows, toRow(emptyDomainConfig(domain))].sort((a, b) => a.domain.localeCompare(b.domain)));
    }
    this.newDomain.set('');
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected discard(): void {
    this.model.set(structuredClone(this.saved()));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.store.canEdit() || this.saving()) return;
    const ok = await submit(this.form, async () => {
      this.saving.set(true);
      try {
        const configs = await firstValueFrom(this.api.saveDomainConfigs(this.store.funnel()!.slug, this.model().map(toConfig)));
        const rows = mergeDomainConfigs(this.model().map((r) => r.domain), configs).map(toRow);
        this.saved.set(rows);
        this.model.set(structuredClone(rows));
        toast.success('Domínios salvos');
      } catch (err) {
        toast.error(toApiError(err).message);
      } finally {
        this.saving.set(false);
      }
      return undefined;
    });
    if (!ok) this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }
}
