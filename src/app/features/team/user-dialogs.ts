import { Component, computed, inject, signal } from '@angular/core';
import { FormField, email, form, maxLength, required, validate } from '@angular/forms/signals';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { firstValueFrom } from 'rxjs';
import type { PanelUser, PermissionGroup } from '@core/models';
import { UsersApi } from '@core/api-services/users.api';
import { toApiError } from '@core/api/api-error';
import { passwordIssues } from '@domain/password-rules';
import { type GroupState, groupState, toggleGroup } from '@domain/permissions';
import { FORM_UI } from '@shared/ui/form';
import { PasswordField } from '@shared/ui/password-field';

const strong = ({ value }: { value: () => string }) => {
  const issues = passwordIssues(value());
  return value() && issues.length ? { kind: 'weak', message: 'A senha não é forte o suficiente.' } : undefined;
};

/** Criar ou editar usuário. Só administradores veem o interruptor "Administrador". */
@Component({
  selector: 'app-user-dialog',
  imports: [FormField, HlmButton, HlmInput, HlmSpinner, HlmSwitch, PasswordField, FORM_UI],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <h2 class="text-base font-semibold">{{ ctx.user ? 'Editar ' + (ctx.user.name || ctx.user.email) : 'Novo usuário' }}</h2>
    <form class="flex flex-col gap-4" novalidate (submit)="save($event)">
      <app-field label="E-mail">
        <input hlmInput id="u-email" type="email" autocomplete="off" [formField]="form.email" />
      </app-field>
      <app-field label="Nome" [optional]="true">
        <input hlmInput id="u-name" autocomplete="off" [formField]="form.name" />
      </app-field>
      @if (!ctx.user) {
        <app-password-field label="Senha inicial" [formField]="form.password" />
      }
      @if (ctx.meIsAdmin) {
        <app-switch-row labelId="u-admin" label="Administrador" description="Acesso a tudo, em todos os projetos.">
          <hlm-switch [formField]="form.isAdmin" aria-labelledby="u-admin" aria-describedby="u-admin-desc" />
        </app-switch-row>
      }
      <app-switch-row labelId="u-active" label="Ativo" description="Inativo não entra no painel, e a sessão aberta cai na próxima ação.">
        <hlm-switch [formField]="form.isActive" aria-labelledby="u-active" aria-describedby="u-active-desc" />
      </app-switch-row>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(undefined)">Cancelar</button>
        <button hlmBtn type="submit" [disabled]="saving()">
          @if (saving()) {
            <hlm-spinner class="size-4" aria-hidden="true" />
          }
          {{ ctx.user ? 'Salvar' : 'Criar usuário' }}
        </button>
      </div>
    </form>
  `,
})
export class UserDialog {
  protected readonly ref = inject<BrnDialogRef<PanelUser | undefined>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ user: PanelUser | null; meIsAdmin: boolean }>();
  private readonly api = inject(UsersApi);
  protected readonly saving = signal(false);

  private readonly model = signal({
    email: this.ctx.user?.email ?? '',
    name: this.ctx.user?.name ?? '',
    password: '',
    isAdmin: this.ctx.user?.isAdmin ?? false,
    isActive: this.ctx.user?.isActive ?? true,
  });
  protected readonly form = form(this.model, (p) => {
    required(p.email, { message: 'Informe o e-mail.' });
    email(p.email, { message: 'Informe um e-mail válido.' });
    maxLength(p.email, 190, { message: 'Use até 190 caracteres.' });
    maxLength(p.name, 120, { message: 'Use até 120 caracteres.' });
    required(p.password, { message: 'Defina a senha inicial.', when: () => !this.ctx.user });
    validate(p.password, strong);
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    const m = this.model();
    const base = { email: m.email.trim().toLowerCase(), name: m.name.trim() || null, isActive: m.isActive };
    this.saving.set(true);
    try {
      const saved = this.ctx.user
        ? await firstValueFrom(this.api.update(this.ctx.user.id, { ...base, ...(this.ctx.meIsAdmin ? { isAdmin: m.isAdmin } : {}) }))
        : await firstValueFrom(this.api.create({ ...base, password: m.password, isAdmin: this.ctx.meIsAdmin && m.isAdmin }));
      this.ref.close(saved);
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}

/** Redefinir a senha de outro usuário. */
@Component({
  selector: 'app-user-password-dialog',
  imports: [FormField, HlmButton, HlmSpinner, PasswordField],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Redefinir senha</h2>
      <p class="text-muted-foreground mt-1 text-sm">Nova senha para {{ ctx.user.email }}. Passe a senha para a pessoa por um canal seguro.</p>
    </div>
    <form class="flex flex-col gap-4" novalidate (submit)="save($event)">
      <app-password-field label="Nova senha" [formField]="form.password" />
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button hlmBtn variant="outline" type="button" (click)="ref.close(false)">Cancelar</button>
        <button hlmBtn type="submit" [disabled]="saving()">
          @if (saving()) {
            <hlm-spinner class="size-4" aria-hidden="true" />
          }
          Salvar senha
        </button>
      </div>
    </form>
  `,
})
export class UserPasswordDialog {
  protected readonly ref = inject<BrnDialogRef<boolean>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<{ user: PanelUser }>();
  private readonly api = inject(UsersApi);
  protected readonly saving = signal(false);
  private readonly model = signal({ password: '' });
  protected readonly form = form(this.model, (p) => {
    required(p.password, { message: 'Informe a nova senha.' });
    validate(p.password, strong);
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form.password().focusBoundControl();
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.setPassword(this.ctx.user.id, this.model().password));
      this.ref.close(true);
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}

export interface AccessContext {
  user: PanelUser;
  catalog: PermissionGroup[];
  projects: { id: number; name: string }[];
}

/** Permissões (matriz por grupo) e projetos que o usuário vê. Só administradores. */
@Component({
  selector: 'app-user-access-dialog',
  imports: [HlmButton, HlmSpinner],
  host: { class: 'flex max-h-[85dvh] flex-col gap-4' },
  template: `
    <div>
      <h2 class="text-base font-semibold">Acesso de {{ ctx.user.name || ctx.user.email }}</h2>
      <p class="text-muted-foreground mt-1 text-sm">O que a pessoa pode fazer e em quais projetos.</p>
    </div>
    <div class="-mx-1 flex min-h-0 flex-col gap-5 overflow-y-auto px-1">
      <section aria-labelledby="acc-perms">
        <h3 id="acc-perms" class="mb-2 text-sm font-semibold">Permissões</h3>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          @for (g of ctx.catalog; track g.key) {
            @let state = stateOf(g);
            <fieldset class="rounded-lg border p-3">
              <legend class="px-1">
                <label class="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    class="accent-foreground size-4"
                    [checked]="state === 'all'"
                    [indeterminate]="state === 'some'"
                    (change)="toggleAll(g, $any($event.target).checked)"
                  />
                  {{ g.label }}
                </label>
              </legend>
              <div class="flex flex-col gap-1.5 ps-1">
                @for (p of g.permissions; track p.key) {
                  <label class="flex items-center gap-2 text-sm">
                    <input type="checkbox" class="accent-foreground size-4" [checked]="perms().includes(p.key)" (change)="toggle(p.key, $any($event.target).checked)" />
                    {{ p.label }}
                  </label>
                }
              </div>
            </fieldset>
          }
        </div>
      </section>
      <section aria-labelledby="acc-projects">
        <h3 id="acc-projects" class="text-sm font-semibold">Projetos</h3>
        <p class="text-muted-foreground mb-2 text-xs">Sem nenhum marcado, a pessoa não vê projeto algum.</p>
        @if (ctx.projects.length) {
          <div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            @for (p of ctx.projects; track p.id) {
              <label class="flex items-center gap-2 text-sm">
                <input type="checkbox" class="accent-foreground size-4" [checked]="funnelIds().includes(p.id)" (change)="toggleProject(p.id, $any($event.target).checked)" />
                {{ p.name }}
              </label>
            }
          </div>
        } @else {
          <p class="text-muted-foreground text-sm">Nenhum projeto cadastrado.</p>
        }
      </section>
    </div>
    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
      <span class="text-muted-foreground me-auto text-xs">{{ perms().length }} permiss{{ perms().length === 1 ? 'ão' : 'ões' }} · {{ funnelIds().length }} projeto(s)</span>
      <button hlmBtn variant="outline" type="button" (click)="ref.close(undefined)">Cancelar</button>
      <button hlmBtn type="button" [disabled]="saving() || !dirty()" (click)="save()">
        @if (saving()) {
          <hlm-spinner class="size-4" aria-hidden="true" />
        }
        Salvar acesso
      </button>
    </div>
  `,
})
export class UserAccessDialog {
  protected readonly ref = inject<BrnDialogRef<PanelUser | undefined>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<AccessContext>();
  private readonly api = inject(UsersApi);
  protected readonly saving = signal(false);
  protected readonly perms = signal<string[]>([...this.ctx.user.permissions]);
  protected readonly funnelIds = signal<number[]>([...this.ctx.user.funnelIds]);
  private readonly permsDirty = computed(() => [...this.perms()].sort().join() !== [...this.ctx.user.permissions].sort().join());
  private readonly funnelsDirty = computed(() => [...this.funnelIds()].sort().join() !== [...this.ctx.user.funnelIds].sort().join());
  protected readonly dirty = computed(() => this.permsDirty() || this.funnelsDirty());

  protected stateOf(g: PermissionGroup): GroupState {
    return groupState(this.perms(), g.permissions.map((p) => p.key));
  }

  protected toggleAll(g: PermissionGroup, on: boolean): void {
    this.perms.set(toggleGroup(this.perms(), g.permissions.map((p) => p.key), on));
  }

  protected toggle(key: string, on: boolean): void {
    this.perms.update((list) => (on ? [...new Set([...list, key])] : list.filter((k) => k !== key)));
  }

  protected toggleProject(id: number, on: boolean): void {
    this.funnelIds.update((list) => (on ? [...new Set([...list, id])] : list.filter((k) => k !== id)));
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      let user = this.ctx.user;
      if (this.permsDirty()) user = await firstValueFrom(this.api.setPermissions(user.id, this.perms()));
      if (this.funnelsDirty()) user = await firstValueFrom(this.api.setFunnels(user.id, this.funnelIds()));
      this.ref.close(user);
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
