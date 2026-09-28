import { Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowDown, lucideArrowUp, lucidePencil, lucidePlus, lucideTrash2 } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { firstValueFrom } from 'rxjs';
import type { ManualField, ManualFieldType, ManualRecord } from '@core/models';
import { ModulesApi } from '@core/api-services/modules.api';
import { toApiError } from '@core/api/api-error';
import { FIELD_TYPES, buildManualValues, fieldTypeLabel, maskCnpj, maskCurrency } from '@domain/manual-fields';
import { maskPhone } from '@domain/phone';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { SELECT_CLASS } from '@shared/ui/form';

/** Inserir registro manual: um controle por campo, com máscara por tipo. */
@Component({
  selector: 'app-manual-record-dialog',
  imports: [HlmButton, HlmInput, HlmSpinner],
  host: { class: 'flex max-h-[85dvh] flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Inserir registro</h2>
      <p class="text-muted-foreground mt-1 text-sm">Campos com * são obrigatórios.</p>
    </div>
    <form class="flex min-h-0 flex-col gap-4" novalidate (submit)="save($event)">
      <div class="-mx-1 grid grid-cols-1 min-h-0 gap-4 overflow-y-auto px-1 sm:grid-cols-2">
        @for (f of ctx.fields; track f.id) {
          <div class="flex min-w-0 flex-col gap-1.5">
            <label class="text-sm font-medium" [for]="'mf-' + f.key">{{ f.label }}{{ f.required ? ' *' : '' }}</label>
            @if (f.type === 'boolean') {
              <select [id]="'mf-' + f.key" [class]="selectClass" [value]="values()[f.key] ?? 'Não'" (change)="set(f, $any($event.target).value)">
                <option value="Não">Não</option>
                <option value="Sim">Sim</option>
              </select>
            } @else {
              <input
                hlmInput
                [id]="'mf-' + f.key"
                autocomplete="off"
                [attr.inputmode]="inputMode(f.type)"
                [placeholder]="placeholder(f.type)"
                [value]="values()[f.key] ?? ''"
                (input)="onInput(f, $event)"
                [attr.aria-invalid]="errors()[f.key] ? true : null"
                [attr.aria-describedby]="errors()[f.key] ? 'mf-' + f.key + '-err' : null"
              />
            }
            @if (errors()[f.key]; as e) {
              <p [id]="'mf-' + f.key + '-err'" class="text-destructive text-xs" role="alert">{{ e }}</p>
            }
          </div>
        }
      </div>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(undefined)">Cancelar</button>
        <button hlmBtn type="submit" [disabled]="saving()">
          @if (saving()) {
            <hlm-spinner class="size-4" aria-hidden="true" />
          }
          Salvar registro
        </button>
      </div>
    </form>
  `,
})
export class ManualRecordDialog {
  protected readonly ref = inject<BrnDialogRef<ManualRecord | undefined>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ slug: string; fields: ManualField[] }>();
  private readonly api = inject(ModulesApi);
  protected readonly selectClass = SELECT_CLASS;
  protected readonly saving = signal(false);
  protected readonly values = signal<Record<string, string>>({});
  protected readonly errors = signal<Record<string, string>>({});

  protected inputMode(type: ManualFieldType): string | null {
    return type === 'number' || type === 'cnpj' ? 'numeric' : type === 'whatsapp' ? 'tel' : null;
  }

  protected placeholder(type: ManualFieldType): string {
    return type === 'number' ? 'R$ 0,00' : type === 'cnpj' ? '00.000.000/0000-00' : type === 'whatsapp' ? '(00) 00000-0000' : '';
  }

  protected set(f: ManualField, value: string): void {
    this.values.update((v) => ({ ...v, [f.key]: value }));
    if (this.errors()[f.key]) {
      this.errors.update((e) => {
        const next = { ...e };
        delete next[f.key];
        return next;
      });
    }
  }

  protected onInput(f: ManualField, event: Event): void {
    const el = event.target as HTMLInputElement;
    const masked = f.type === 'number' ? maskCurrency(el.value) : f.type === 'cnpj' ? maskCnpj(el.value) : f.type === 'whatsapp' ? maskPhone(el.value) : el.value;
    if (masked !== el.value) el.value = masked;
    this.set(f, masked);
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const raw: Record<string, unknown> = { ...this.values() };
    for (const f of this.ctx.fields) if (f.type === 'boolean') raw[f.key] = raw[f.key] ?? 'Não';
    const { values, errors } = buildManualValues(this.ctx.fields, raw);
    this.errors.set(errors);
    const first = this.ctx.fields.find((f) => errors[f.key]);
    if (first) {
      document.getElementById('mf-' + first.key)?.focus();
      return;
    }
    this.saving.set(true);
    try {
      this.ref.close(await firstValueFrom(this.api.createManual(this.ctx.slug, values)));
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}

/** Gerenciar campos: criar, renomear, tipo, obrigatório, ordem e excluir. */
@Component({
  selector: 'app-manual-fields-dialog',
  imports: [HlmButton, HlmInput, NgIcon],
  providers: [provideIcons({ lucideArrowUp, lucideArrowDown, lucidePencil, lucideTrash2, lucidePlus })],
  host: { class: 'flex max-h-[85dvh] flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Campos dos registros manuais</h2>
      <p class="text-muted-foreground mt-1 text-sm">Excluir um campo tira a coluna da tabela; os valores já salvos não são apagados.</p>
    </div>
    <ul class="-mx-1 flex min-h-0 flex-col gap-2 overflow-y-auto px-1">
      @for (f of sorted(); track f.id; let first = $first; let last = $last) {
        <li class="flex flex-wrap items-center gap-2 rounded-lg border p-2">
          @if (editing() === f.id) {
            <label class="sr-only" [for]="'fe-l-' + f.id">Nome do campo</label>
            <input hlmInput [id]="'fe-l-' + f.id" class="h-8 min-w-40 flex-1" [value]="draftLabel()" (input)="draftLabel.set($any($event.target).value)" (keydown.enter)="saveEdit(f, $event)" />
            <label class="sr-only" [for]="'fe-t-' + f.id">Tipo</label>
            <select [id]="'fe-t-' + f.id" [class]="narrowSelect" (change)="draftType.set($any($event.target).value)">
              @for (t of types; track t.value) {
                <option [value]="t.value" [selected]="t.value === draftType()">{{ t.label }}</option>
              }
            </select>
            <button hlmBtn size="sm" type="button" [disabled]="busy()" (click)="saveEdit(f)">Salvar</button>
            <button hlmBtn size="sm" variant="ghost" type="button" (click)="editing.set(null)">Cancelar</button>
          } @else {
            <!-- min-w-40: sem espaço, o nome desce para a própria linha em vez de ficar espremido pelos botões. -->
            <span class="min-w-40 flex-1">
              <span class="font-medium">{{ f.label }}</span>
              <span class="text-muted-foreground text-xs"> · {{ typeLabel(f.type) }} · <span class="font-mono wrap-anywhere">{{ f.key }}</span></span>
            </span>
            <label class="flex items-center gap-1.5 text-xs">
              <input type="checkbox" class="accent-foreground" [checked]="f.required" [disabled]="busy()" (change)="patch(f, { required: !f.required })" /> obrigatório
            </label>
            <button hlmBtn variant="ghost" size="icon-xs" type="button" [disabled]="first || busy()" [attr.aria-label]="'Subir ' + f.label" (click)="move(f, -1)"><ng-icon name="lucideArrowUp" /></button>
            <button hlmBtn variant="ghost" size="icon-xs" type="button" [disabled]="last || busy()" [attr.aria-label]="'Descer ' + f.label" (click)="move(f, 1)"><ng-icon name="lucideArrowDown" /></button>
            <button hlmBtn variant="ghost" size="icon-xs" type="button" [attr.aria-label]="'Editar ' + f.label" (click)="startEdit(f)"><ng-icon name="lucidePencil" /></button>
            <button hlmBtn variant="ghost" size="icon-xs" type="button" class="text-destructive" [attr.aria-label]="'Excluir ' + f.label" (click)="remove(f)"><ng-icon name="lucideTrash2" /></button>
          }
        </li>
      } @empty {
        <li class="text-muted-foreground text-sm">Nenhum campo ainda.</li>
      }
    </ul>
    <form class="flex flex-wrap items-end gap-2 border-t pt-4" (submit)="add($event)">
      <label class="flex min-w-48 flex-1 flex-col gap-1.5 text-sm font-medium">
        Novo campo
        <input hlmInput placeholder="Cidade" [value]="newLabel()" (input)="newLabel.set($any($event.target).value)" />
      </label>
      <label class="flex flex-col gap-1.5 text-sm font-medium">
        Tipo
        <select [class]="narrowSelect" (change)="newType.set($any($event.target).value)">
          @for (t of types; track t.value) {
            <option [value]="t.value" [selected]="t.value === newType()">{{ t.label }}</option>
          }
        </select>
      </label>
      <label class="flex h-8 items-center gap-1.5 text-sm"><input type="checkbox" class="accent-foreground" [checked]="newRequired()" (change)="newRequired.set(!newRequired())" /> obrigatório</label>
      <button hlmBtn type="submit" [disabled]="!newLabel().trim() || busy()"><ng-icon name="lucidePlus" /> Adicionar</button>
    </form>
    <div class="flex justify-end">
      <button hlmBtn variant="outline" type="button" (click)="ref.close(changed)">Fechar</button>
    </div>
  `,
})
export class ManualFieldsDialog {
  protected readonly ref = inject<BrnDialogRef<boolean>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ slug: string; fields: ManualField[] }>();
  private readonly api = inject(ModulesApi);
  private readonly confirm = inject(ConfirmService);
  /** Troca w-full por w-36 (somar as duas não funciona: no CSS gerado, .w-full vem depois). */
  protected readonly narrowSelect = SELECT_CLASS.replace('w-full', 'w-36');
  protected readonly types = FIELD_TYPES;
  protected readonly typeLabel = fieldTypeLabel;

  private readonly fields = signal<ManualField[]>([...this.ctx.fields]);
  protected readonly sorted = computed(() => [...this.fields()].sort((a, b) => a.position - b.position || a.id - b.id));
  protected readonly busy = signal(false);
  protected readonly editing = signal<number | null>(null);
  protected readonly draftLabel = signal('');
  protected readonly draftType = signal<ManualFieldType>('text');
  protected readonly newLabel = signal('');
  protected readonly newType = signal<ManualFieldType>('text');
  protected readonly newRequired = signal(false);
  protected changed = false;

  private async run<T>(op: () => Promise<T>): Promise<T | undefined> {
    this.busy.set(true);
    try {
      const r = await op();
      this.changed = true;
      return r;
    } catch (err) {
      toast.error(toApiError(err).message);
      return undefined;
    } finally {
      this.busy.set(false);
    }
  }

  private replace(field: ManualField): void {
    this.fields.update((list) => list.map((f) => (f.id === field.id ? field : f)));
  }

  protected startEdit(f: ManualField): void {
    this.editing.set(f.id);
    this.draftLabel.set(f.label);
    this.draftType.set(f.type);
  }

  protected async saveEdit(f: ManualField, event?: Event): Promise<void> {
    event?.preventDefault();
    const label = this.draftLabel().trim();
    if (!label) {
      toast.error('Informe o nome do campo.');
      return;
    }
    const saved = await this.run(() => firstValueFrom(this.api.updateField(this.ctx.slug, f.id, { label, type: this.draftType() })));
    if (saved) {
      this.replace(saved);
      this.editing.set(null);
    }
  }

  protected async patch(f: ManualField, payload: { required: boolean }): Promise<void> {
    const saved = await this.run(() => firstValueFrom(this.api.updateField(this.ctx.slug, f.id, payload)));
    if (saved) this.replace(saved);
  }

  /** Troca de lugar com o vizinho (dois PATCH de `position`, sempre distintos). */
  protected async move(f: ManualField, dir: -1 | 1): Promise<void> {
    const list = this.sorted();
    const i = list.findIndex((x) => x.id === f.id);
    const other = list[i + dir];
    if (!other) return;
    await this.run(async () => {
      this.replace(await firstValueFrom(this.api.updateField(this.ctx.slug, f.id, { position: i + dir + 1 })));
      this.replace(await firstValueFrom(this.api.updateField(this.ctx.slug, other.id, { position: i + 1 })));
      // Normaliza os demais para 1..n (posições antigas podiam repetir).
      for (const [j, x] of this.sorted().entries()) {
        if (x.position !== j + 1) this.replace(await firstValueFrom(this.api.updateField(this.ctx.slug, x.id, { position: j + 1 })));
      }
    });
  }

  protected async remove(f: ManualField): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Excluir o campo "${f.label}"?`,
      description: 'Ele sai do formulário e da tabela. Os valores já salvos nos registros não são apagados.',
      confirmLabel: 'Excluir campo',
      destructive: true,
    });
    if (!ok) return;
    const done = await this.run(() => firstValueFrom(this.api.deleteField(this.ctx.slug, f.id)));
    if (done !== undefined) this.fields.update((list) => list.filter((x) => x.id !== f.id));
  }

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    const label = this.newLabel().trim();
    if (!label) return;
    const created = await this.run(() => firstValueFrom(this.api.createField(this.ctx.slug, { label, type: this.newType(), required: this.newRequired() })));
    if (created) {
      this.fields.update((list) => [...list, created]);
      this.newLabel.set('');
      this.newType.set('text');
      this.newRequired.set(false);
    }
  }
}
