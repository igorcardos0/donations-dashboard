import { Component, computed, inject, signal } from '@angular/core';
import { FormField, applyEach, form, maxLength, submit } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLock, lucideFileText, lucidePlus, lucideX } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { firstValueFrom } from 'rxjs';
import type { SlugConfig } from '@core/models';
import { FunnelsApi } from '@core/api-services/funnels.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { type HasUnsavedChanges, trackUnsavedChanges } from '@core/state/unsaved-changes';
import { idOrNull, textOrNull } from '@domain/project-settings';
import { type ResolvedFields, type TrackField, emptySlugConfig, pageLabel, planSlugSave, resolveScenario } from '@domain/tracking';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { SaveBar } from './save-bar';
import { SELECT_CLASS, SETTINGS_UI } from './settings-ui';
import { SettingsStore } from './settings.store';
import { TrackingFields } from './tracking-fields';

interface PageCard {
  pageSlug: string;
  utmifyEnabled: boolean;
  capiEnabled: boolean;
  pixelKeys: string[];
  text: Record<string, string>;
}

const FIELDS: TrackField[] = ['token', 'platform', 'label', 'code'];
const KEYS = Object.fromEntries(FIELDS.map((f) => [f, f])) as Partial<Record<TrackField, string>>;
const MAX: Record<string, number> = { token: 12, platform: 120, label: 80, code: 64 };

function toCard(c: SlugConfig): PageCard {
  const s = (v: string | number | null) => (v == null ? '' : String(v));
  return {
    pageSlug: c.pageSlug,
    utmifyEnabled: c.utmifyEnabled,
    capiEnabled: c.capiEnabled,
    pixelKeys: [...(c.pixelKeys ?? [])],
    text: { token: s(c.utmifyTokenId), platform: s(c.utmifyPlatform), label: s(c.productLabel), code: s(c.productCode) },
  };
}

function toConfig(c: PageCard, pageDomain: string): SlugConfig {
  return {
    pageSlug: c.pageSlug,
    pageDomain,
    utmifyEnabled: c.utmifyEnabled,
    capiEnabled: c.capiEnabled,
    pixelKeys: c.pixelKeys,
    utmifyTokenId: idOrNull(c.text['token']),
    utmifyPlatform: textOrNull(c.text['platform']),
    productLabel: textOrNull(c.text['label']),
    productCode: textOrNull(c.text['code']),
  };
}

const bySlug = (a: { pageSlug: string }, b: { pageSlug: string }) =>
  (a.pageSlug === '') !== (b.pageSlug === '') ? (a.pageSlug === '' ? 1 : -1) : a.pageSlug.localeCompare(b.pageSlug);

/** Envio por página (slug), por domínio da página. Mais específico: vence o cenário Checkout. */
@Component({
  selector: 'app-settings-pages',
  imports: [FormField, HlmButton, HlmSkeleton, HlmSwitch, NgIcon, EmptyState, ErrorState, SaveBar, TrackingFields, SETTINGS_UI],
  providers: [provideIcons({ lucideLock, lucidePlus, lucideX, lucideFileText })],
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  template: `
    <form id="settings-pages" class="flex flex-col gap-5" novalidate (submit)="save($event)">
      <p class="text-muted-foreground text-sm">
        Ajustes para páginas específicas do site. Valem para o <strong class="text-foreground font-medium">Checkout</strong> (e a identificação pelo
        nome); a plataforma da página vale para todos os cenários. Campo vazio herda do cenário Checkout.
      </p>

      <div class="flex flex-wrap items-end gap-3">
        <label class="flex min-w-[14rem] flex-col gap-1.5">
          <span class="text-sm font-medium">Subdomínio da página</span>
          <select [class]="selectClass" (change)="changeTab($any($event.target))">
            @for (d of domains(); track d) {
              <option [value]="d" [selected]="d === tab()">{{ d ? d + '.…' : 'Qualquer domínio' }}</option>
            }
          </select>
        </label>
        @if (store.canEdit() && status() === 'ready') {
          <label class="flex min-w-[14rem] flex-col gap-1.5">
            <span class="text-sm font-medium">Adicionar página</span>
            <select [class]="selectClass" [disabled]="!available().length" (change)="add($any($event.target))">
              <option value="__none__">{{ available().length ? '— escolha uma página —' : '— todas as páginas já estão na lista —' }}</option>
              @for (s of available(); track s) {
                <option [value]="s">{{ label(s) }}</option>
              }
            </select>
          </label>
        }
      </div>
      @if (!tab()) {
        <p class="text-muted-foreground -mt-2 text-xs">"Qualquer domínio" é usado quando a página não tem configuração no domínio exato em que foi aberta.</p>
      }

      @if (!store.canEdit()) {
        <div class="rounded-xl border">
          <app-empty-state icon="lucideLock" title="Sem permissão para ver" description="As configurações por página só aparecem para quem pode editar projetos." />
        </div>
      } @else if (status() === 'error') {
        <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="loadTab(tab())" /></div>
      } @else if (status() === 'loading') {
        <hlm-skeleton class="h-48 w-full rounded-xl" />
      } @else {
        <fieldset class="contents" [disabled]="!store.canEdit()">
          @if (!model().length) {
            <div class="rounded-xl border">
              <app-empty-state
                icon="lucideFileText"
                title="Nenhuma página com configuração própria"
                description="Todas as páginas deste domínio usam o cenário Checkout. Adicione uma página para mudar token, produto ou pixels só nela."
              />
            </div>
          }
          @for (card of form; track card.pageSlug().value(); let i = $index) {
            @let c = model()[i];
            <app-settings-card [title]="label(c.pageSlug)" [description]="cardStatus(c)">
              @if (store.canEdit()) {
                <button cardAction hlmBtn variant="ghost" size="icon-sm" type="button" [attr.aria-label]="'Remover configuração de ' + label(c.pageSlug)" (click)="remove(i)">
                  <ng-icon name="lucideX" />
                </button>
              }
              <div class="flex flex-wrap gap-x-6 gap-y-2">
                <label class="flex items-center gap-2 text-sm">
                  <hlm-switch [formField]="card.utmifyEnabled" [aria-label]="'Enviar ' + label(c.pageSlug) + ' para a Utmify'" /> Utmify
                </label>
                <label class="flex items-center gap-2 text-sm">
                  <hlm-switch [formField]="card.capiEnabled" [aria-label]="'Enviar ' + label(c.pageSlug) + ' para a Meta'" /> Meta
                </label>
              </div>
              <app-tracking-fields
                [text]="card.text"
                [fields]="fields"
                [keys]="keys"
                [resolved]="checkout()"
                [tokens]="store.tokens()"
                [pixelGroups]="store.pixelGroups()"
                [idPrefix]="'pg-' + i + '-'"
              />
              <fieldset class="flex flex-col gap-2">
                <legend class="mb-1 text-sm font-medium">Grupos de pixels (Meta)</legend>
                @if (pixelChoices(c).length) {
                  <div class="flex flex-wrap gap-x-5 gap-y-2">
                    @for (g of pixelChoices(c); track g) {
                      <label class="flex items-center gap-2 text-sm">
                        <input type="checkbox" class="accent-foreground size-4" [checked]="c.pixelKeys.includes(g)" (change)="togglePixel(i, g)" />
                        <span class="font-mono text-xs">{{ g }}</span>
                        @if (!store.pixelGroups().includes(g)) {
                          <span class="text-muted-foreground text-xs">(sem pixels cadastrados)</span>
                        }
                      </label>
                    }
                  </div>
                } @else {
                  <p class="text-muted-foreground text-xs">Nenhum grupo de pixels cadastrado.</p>
                }
                @if (!c.pixelKeys.length) {
                  <p class="text-muted-foreground text-xs">
                    <span class="bg-muted rounded px-1.5 py-px font-medium">Herdado de Checkout</span>
                    <span class="font-mono">{{ checkout().pixel.value }}</span>
                  </p>
                }
              </fieldset>
            </app-settings-card>
          }
        </fieldset>
        @if (store.canEdit()) {
          <app-save-bar [dirty]="dirty()" [saving]="saving()" label="Salvar páginas" (discard)="discard()" />
        }
      }
    </form>
  `,
})
export class PagesSection implements HasUnsavedChanges {
  protected readonly store = inject(SettingsStore);
  private readonly api = inject(FunnelsApi);
  private readonly confirm = inject(ConfirmService);

  protected readonly domains = signal<string[]>(['']);
  protected readonly tab = signal('');
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<ApiError | null>(null);
  private readonly slugs = signal<string[]>([]);
  private readonly saved = signal<SlugConfig[]>([]);
  protected readonly model = signal<PageCard[]>([]);
  protected readonly form = form(this.model, (cards) =>
    applyEach(cards, (card) => {
      for (const k of FIELDS) maxLength(card.text[k], MAX[k], { message: `Use até ${MAX[k]} caracteres.` });
    }),
  );
  protected readonly saving = signal(false);
  protected readonly selectClass = SELECT_CLASS;
  protected readonly fields = FIELDS;
  protected readonly keys = KEYS;

  private readonly configs = computed(() => this.model().map((c) => toConfig(c, this.tab())));
  protected readonly dirty = computed(() => {
    const plan = planSlugSave(this.saved(), this.configs(), this.tab());
    return plan.removed.length + plan.added.length + plan.changed.length > 0;
  });
  protected readonly checkout = computed<ResolvedFields>(() => resolveScenario(this.store.funnel()!, 'checkout'));
  protected readonly available = computed(() => {
    const open = new Set(this.model().map((c) => c.pageSlug));
    return this.slugs().filter((s) => !open.has(s));
  });

  constructor() {
    trackUnsavedChanges(this);
    // No backend, até a leitura destas configurações exige abrigos.edit.
    if (this.store.canEdit()) void this.init();
  }

  private async init(): Promise<void> {
    try {
      const { domains } = await firstValueFrom(this.api.pageDomains(this.store.funnel()!.slug));
      this.domains.set(['', ...domains]);
    } catch {
      toast.error('Não foi possível carregar os domínios. "Qualquer domínio" continua disponível.');
    }
    await this.loadTab('');
  }

  async loadTab(domain: string): Promise<void> {
    const slug = this.store.funnel()!.slug;
    this.status.set('loading');
    try {
      const [pages, configs] = await Promise.all([
        firstValueFrom(this.api.pageSlugs(slug, domain || undefined)),
        firstValueFrom(this.api.slugConfigs(slug, domain)),
      ]);
      if (this.tab() !== domain) return;
      this.slugs.set([...pages.slugs, ...(pages.hasNull ? [''] : [])]);
      this.saved.set(configs);
      this.model.set(configs.map(toCard).sort(bySlug));
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  protected async changeTab(select: HTMLSelectElement): Promise<void> {
    const next = select.value;
    if (this.dirty()) {
      const leave = await this.confirm.ask({
        title: 'Descartar alterações?',
        description: `As alterações nas páginas de "${this.tab() || 'Qualquer domínio'}" ainda não foram salvas.`,
        confirmLabel: 'Trocar sem salvar',
        cancelLabel: 'Continuar editando',
        destructive: true,
      });
      if (!leave) {
        select.value = this.tab();
        return;
      }
    }
    this.tab.set(next);
    void this.loadTab(next);
  }

  protected label = pageLabel;

  protected cardStatus(c: PageCard): string {
    if (!c.utmifyEnabled && !c.capiEnabled) return 'Não envia nada desta página.';
    if (!c.utmifyEnabled) return 'Envia só para a Meta.';
    if (!c.capiEnabled) return 'Envia só para a Utmify.';
    return 'Envia para a Utmify e a Meta.';
  }

  protected pixelChoices(c: PageCard): string[] {
    return [...new Set([...this.store.pixelGroups(), ...c.pixelKeys])];
  }

  protected add(select: HTMLSelectElement): void {
    const slug = select.value;
    select.value = '__none__';
    if (slug === '__none__') return;
    this.model.update((cards) => [...cards, toCard(emptySlugConfig(slug, this.tab()))].sort(bySlug));
  }

  protected remove(i: number): void {
    this.model.update((cards) => cards.filter((_, j) => j !== i));
  }

  protected togglePixel(i: number, key: string): void {
    this.model.update((cards) =>
      cards.map((c, j) =>
        j === i ? { ...c, pixelKeys: c.pixelKeys.includes(key) ? c.pixelKeys.filter((k) => k !== key) : [...c.pixelKeys, key] } : c,
      ),
    );
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected discard(): void {
    this.model.set(this.saved().map(toCard).sort(bySlug));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.store.canEdit() || this.saving()) return;
    const domain = this.tab();
    const plan = planSlugSave(this.saved(), this.configs(), domain);
    const ok = await submit(this.form, async () => {
      if (plan.removed.length || plan.silenced.length) {
        const parts = [
          plan.removed.length
            ? `Serão apagadas as configurações de ${plan.removed.map(pageLabel).join(', ')}: essas páginas voltam a usar o cenário Checkout.`
            : '',
          plan.silenced.length ? `${plan.silenced.map(pageLabel).join(', ')} deixa${plan.silenced.length > 1 ? 'm' : ''} de enviar para a Utmify e a Meta.` : '',
        ];
        const go = await this.confirm.ask({
          title: `Salvar páginas de "${domain || 'Qualquer domínio'}"?`,
          description: parts.filter(Boolean).join(' '),
          confirmLabel: 'Salvar',
          destructive: plan.removed.length > 0,
        });
        if (!go) return undefined;
      }
      this.saving.set(true);
      try {
        const configs = await firstValueFrom(this.api.saveSlugConfigs(this.store.funnel()!.slug, domain, plan.payload));
        this.saved.set(configs);
        this.model.set(configs.map(toCard).sort(bySlug));
        toast.success('Páginas salvas');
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
