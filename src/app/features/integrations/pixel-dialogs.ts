import { Component, computed, inject, signal } from '@angular/core';
import { FormField, applyEach, form, maxLength, pattern, required, validate } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideX } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { firstValueFrom } from 'rxjs';
import { IntegrationsApi } from '@core/api-services/integrations.api';
import { toApiError } from '@core/api/api-error';
import { type PixelCard, keywordHasLiteralTrap } from '@domain/pixel-routing';
import { normalizePixelKey } from '@domain/project-settings';
import { FORM_UI } from '@shared/ui/form';

const PIXEL_ID = /^\d+$/;
const tokenRule = (optional: boolean) => ({ value }: { value: () => string }) => {
  const t = value().trim();
  if (!t && optional) return undefined;
  return t.length < 20 ? { kind: 'short', message: 'Token muito curto — verifique o access token do Facebook.' } : undefined;
};

interface NewPixel {
  keyword: string;
  pixelId: string;
  token: string;
}

/** Novo(s) pixel(s) num grupo, cada um com a condição inicial. */
@Component({
  selector: 'app-pixel-create-dialog',
  imports: [FormField, HlmButton, HlmInput, HlmSpinner, HlmSwitch, NgIcon, FORM_UI],
  providers: [provideIcons({ lucidePlus, lucideX })],
  host: { class: 'flex max-h-[85dvh] flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Novo pixel</h2>
      <p class="text-muted-foreground mt-1 text-sm">
        Cada pixel começa com uma condição. Deixe a palavra-chave vazia para o pixel que recebe quando nada casa. Mais condições podem ser adicionadas depois.
      </p>
    </div>
    <form class="flex min-h-0 flex-col gap-4" novalidate (submit)="save($event)">
      <app-field label="Grupo de pixels" hint="Pode ser criado antes do projeto existir. Gravado em maiúsculas, com _ no lugar de espaços.">
        <input hlmInput id="px-group" autocomplete="off" list="px-groups" class="font-mono" placeholder="PATAS_DO_SOL" [formField]="form.group" />
        <datalist id="px-groups">
          @for (g of ctx.groups; track g) {
            <option [value]="g"></option>
          }
        </datalist>
      </app-field>
      <div class="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1">
        @for (p of form.pixels; track $index; let i = $index) {
          <fieldset class="flex flex-col gap-3 rounded-lg border p-3">
            <legend class="flex w-full items-center justify-between px-1 text-sm font-medium">
              Pixel {{ i + 1 }}
              @if (model().pixels.length > 1) {
                <button hlmBtn variant="ghost" size="icon-xs" type="button" [attr.aria-label]="'Remover pixel ' + (i + 1)" (click)="removeBlock(i)"><ng-icon name="lucideX" /></button>
              }
            </legend>
            <app-field label="Palavra-chave (contida no utm_campaign)" [optional]="true" [hint]="trapHint(model().pixels[i].keyword)">
              <input hlmInput [id]="'px-kw-' + i" autocomplete="off" placeholder="LUNA — vazio: recebe quando nada casa" [formField]="p.keyword" />
            </app-field>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <app-field label="ID do pixel">
                <input hlmInput [id]="'px-id-' + i" inputmode="numeric" autocomplete="off" class="font-mono" [formField]="p.pixelId" />
              </app-field>
              <app-field label="Access token">
                <input hlmInput [id]="'px-tk-' + i" autocomplete="off" spellcheck="false" class="font-mono" placeholder="EAAN…" [formField]="p.token" />
              </app-field>
            </div>
          </fieldset>
        }
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <button hlmBtn variant="outline" size="sm" type="button" (click)="addBlock()"><ng-icon name="lucidePlus" /> Outro pixel</button>
        <label class="flex items-center gap-2 text-sm"><hlm-switch [formField]="form.isActive" aria-label="Criar ativos" /> Criar ativos</label>
      </div>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(false)">Cancelar</button>
        <button hlmBtn type="submit" [disabled]="saving()">
          @if (saving()) {
            <hlm-spinner class="size-4" aria-hidden="true" />
          }
          Criar {{ model().pixels.length > 1 ? model().pixels.length + ' pixels' : 'pixel' }}
        </button>
      </div>
    </form>
  `,
})
export class PixelCreateDialog {
  protected readonly ref = inject<BrnDialogRef<boolean>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ group: string; groups: string[] }>();
  private readonly api = inject(IntegrationsApi);
  protected readonly saving = signal(false);

  protected readonly model = signal({ group: this.ctx.group, isActive: true, pixels: [{ keyword: '', pixelId: '', token: '' }] as NewPixel[] });
  protected readonly form = form(this.model, (p) => {
    required(p.group, { message: 'Informe o grupo.' });
    maxLength(p.group, 64, { message: 'Use até 64 caracteres.' });
    applyEach(p.pixels, (px) => {
      maxLength(px.keyword, 255, { message: 'Use até 255 caracteres.' });
      required(px.pixelId, { message: 'Informe o ID do pixel.' });
      pattern(px.pixelId, PIXEL_ID, { message: 'O ID do pixel deve conter apenas dígitos.' });
      validate(px.token, tokenRule(false));
    });
  });

  protected trapHint(keyword: string): string | null {
    if (!keywordHasLiteralTrap(keyword)) return null;
    const lower = keyword.trim().toLowerCase();
    return `Com espaço ou hífen, só casa com o texto "${lower}" exatamente nessa ordem. Prefira uma palavra curta e única.`;
  }

  protected addBlock(): void {
    this.model.update((m) => ({ ...m, pixels: [...m.pixels, { keyword: '', pixelId: '', token: '' }] }));
  }

  protected removeBlock(i: number): void {
    this.model.update((m) => ({ ...m, pixels: m.pixels.filter((_, j) => j !== i) }));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    const m = this.model();
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.createPixels({
          funnel: normalizePixelKey(m.group),
          routes: m.pixels.map((p) => ({ matchValue: p.keyword.trim() || null, pixelId: p.pixelId.trim(), token: p.token.trim(), isActive: m.isActive })),
        }),
      );
      this.ref.close(true);
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}

/** Editar um pixel (vale para todas as condições dele): grupo, ID, token e status. */
@Component({
  selector: 'app-pixel-edit-dialog',
  imports: [FormField, HlmButton, HlmInput, HlmSpinner, HlmSwitch, FORM_UI],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Editar pixel {{ ctx.card.pixelId }}</h2>
      <p class="text-muted-foreground mt-1 text-sm">
        Vale para as {{ ctx.card.routes.length }} condiç{{ ctx.card.routes.length > 1 ? 'ões' : 'ão' }} deste pixel. As palavras-chave não mudam.
      </p>
    </div>
    <form class="flex flex-col gap-4" novalidate (submit)="save($event)">
      <app-field label="Grupo de pixels" hint="Trocar o grupo move o pixel inteiro.">
        <input hlmInput id="pe-group" class="font-mono" autocomplete="off" list="pe-groups" [formField]="form.group" />
        <datalist id="pe-groups">
          @for (g of ctx.groups; track g) {
            <option [value]="g"></option>
          }
        </datalist>
      </app-field>
      <app-field label="ID do pixel">
        <input hlmInput id="pe-id" inputmode="numeric" class="font-mono" autocomplete="off" [formField]="form.pixelId" />
      </app-field>
      <app-field label="Access token" [optional]="true" [hint]="loadingToken() ? 'Carregando o token atual…' : 'Vazio mantém o atual (' + ctx.card.tokenPreview + ').'">
        <input hlmInput id="pe-token" class="font-mono" autocomplete="off" spellcheck="false" [formField]="form.token" />
      </app-field>
      <label class="flex items-center gap-2 text-sm"><hlm-switch [formField]="form.isActive" aria-label="Todas as condições ativas" /> Todas as condições ativas</label>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(false)">Cancelar</button>
        <button hlmBtn type="submit" [disabled]="saving()">
          @if (saving()) {
            <hlm-spinner class="size-4" aria-hidden="true" />
          }
          Salvar
        </button>
      </div>
    </form>
  `,
})
export class PixelEditDialog {
  protected readonly ref = inject<BrnDialogRef<boolean>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ card: PixelCard; groups: string[]; canReveal: boolean }>();
  private readonly api = inject(IntegrationsApi);
  protected readonly saving = signal(false);
  protected readonly loadingToken = signal(this.ctx.canReveal);
  private originalToken = '';

  protected readonly model = signal({ group: this.ctx.card.group, pixelId: this.ctx.card.pixelId, token: '', isActive: this.ctx.card.active === 'all' });
  protected readonly form = form(this.model, (p) => {
    required(p.group, { message: 'Informe o grupo.' });
    required(p.pixelId, { message: 'Informe o ID do pixel.' });
    pattern(p.pixelId, PIXEL_ID, { message: 'O ID do pixel deve conter apenas dígitos.' });
    validate(p.token, tokenRule(true));
  });
  private readonly tokenChanged = computed(() => !!this.model().token.trim() && this.model().token.trim() !== this.originalToken);

  constructor() {
    if (this.ctx.canReveal) {
      firstValueFrom(this.api.pixelToken(this.ctx.card.routes[0].id))
        .then((t) => {
          this.originalToken = t ?? '';
          if (!this.model().token) this.model.update((m) => ({ ...m, token: t ?? '' }));
        })
        .catch(() => undefined)
        .finally(() => this.loadingToken.set(false));
    }
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    const m = this.model();
    this.saving.set(true);
    try {
      // Uma rota por condição, em sequência. `matchValue` vai sempre (ver IntegrationsApi.updatePixel).
      for (const r of this.ctx.card.routes) {
        await firstValueFrom(
          this.api.updatePixel(r.id, {
            funnel: normalizePixelKey(m.group),
            pixelId: m.pixelId.trim(),
            isActive: m.isActive,
            matchValue: r.matchValue,
            ...(this.tokenChanged() ? { token: m.token.trim() } : {}),
          }),
        );
      }
      this.ref.close(true);
    } catch (err) {
      toast.error(toApiError(err).message);
      this.ref.close(true);
    } finally {
      this.saving.set(false);
    }
  }
}
