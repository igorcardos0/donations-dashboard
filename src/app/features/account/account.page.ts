import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form, required, validate } from '@angular/forms/signals';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { firstValueFrom } from 'rxjs';
import { UsersApi } from '@core/api-services/users.api';
import { toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { InstallService } from '@core/pwa/install.service';
import { type ThemePreference, ThemeService } from '@core/theme/theme.service';
import { passwordIssues } from '@domain/password-rules';
import { permissionLabel } from '@domain/permissions';
import { FORM_UI } from '@shared/ui/form';
import { PageHeader } from '@shared/ui/page-header';
import { PasswordField } from '@shared/ui/password-field';

/** Minha conta: perfil, troca de senha, tema, app instalável e sessão. */
@Component({
  selector: 'app-account-page',
  imports: [FormField, HlmButton, HlmSpinner, PageHeader, PasswordField, FORM_UI],
  host: { class: 'mx-auto flex w-full max-w-3xl flex-col gap-5' },
  template: `
    <app-page-header title="Minha conta" description="Seus dados de acesso e preferências deste navegador." />

    @if (session.user(); as u) {
      <app-settings-card title="Perfil">
        <dl class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          <dt class="text-muted-foreground">Nome</dt>
          <dd>{{ u.name || '—' }}</dd>
          <dt class="text-muted-foreground">E-mail</dt>
          <dd>{{ u.email }}</dd>
          <dt class="text-muted-foreground">Acesso</dt>
          <dd>
            @if (u.isAdmin) {
              Administrador — acesso a tudo
            } @else if (u.permissions.length) {
              <ul class="flex flex-wrap gap-1.5">
                @for (p of u.permissions; track p) {
                  <li class="bg-muted rounded-md px-2 py-0.5 text-xs">{{ label(p) }}</li>
                }
              </ul>
            } @else {
              Nenhuma permissão
            }
          </dd>
        </dl>
        <p class="text-muted-foreground text-xs">Para mudar nome, e-mail ou permissões, fale com um administrador (Equipe).</p>
      </app-settings-card>
    }

    <form class="contents" novalidate (submit)="changePassword($event)">
      <app-settings-card title="Trocar senha" description="Mínimo de 6 caracteres, com letra minúscula, maiúscula, número e símbolo.">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <app-password-field label="Nova senha" [formField]="form.password" />
          <app-password-field label="Repita a nova senha" [generator]="false" [meter]="false" [formField]="form.confirm" />
        </div>
        <div class="flex justify-end">
          <button hlmBtn type="submit" [disabled]="saving()">
            @if (saving()) {
              <hlm-spinner class="size-4" aria-hidden="true" />
            }
            Trocar senha
          </button>
        </div>
      </app-settings-card>
    </form>

    <app-settings-card title="Tema" description="Vale só para este navegador.">
      <fieldset>
        <legend class="sr-only">Tema</legend>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
          @for (t of themes; track t.value) {
            <label class="has-checked:border-foreground has-checked:bg-muted/50 has-focus-visible:ring-ring/50 flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm has-focus-visible:ring-3">
              <input type="radio" name="theme" class="accent-foreground" [checked]="theme.preference() === t.value" (change)="theme.set(t.value)" />
              {{ t.label }}
            </label>
          }
        </div>
      </fieldset>
    </app-settings-card>

    <app-settings-card title="App" description="O painel pode ser instalado no celular e no computador: abre pelo ícone, em tela cheia, sem a barra do navegador.">
      @if (install.installed()) {
        <p class="text-sm">Você está usando o painel como app instalado neste aparelho.</p>
      } @else if (install.available()) {
        <div>
          <button hlmBtn type="button" (click)="install.install()">Instalar o app</button>
        </div>
      } @else {
        <p class="text-muted-foreground text-sm">
          Este navegador não ofereceu a instalação agora. No Chrome e no Edge, procure o ícone de instalar na barra de endereço ou no menu; se o painel já estiver instalado neste aparelho, abra pelo ícone dele.
        </p>
      }
    </app-settings-card>

    <app-settings-card title="Sessão">
      <p class="text-sm">
        Sua sessão neste navegador vale até <strong class="font-medium">{{ expires() }}</strong>. Depois disso, será preciso entrar de novo.
      </p>
      <div>
        <button hlmBtn variant="outline" type="button" (click)="session.logout()">Sair</button>
      </div>
    </app-settings-card>
  `,
})
export class AccountPage {
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  protected readonly install = inject(InstallService);
  private readonly users = inject(UsersApi);

  protected readonly themes: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: 'Igual ao sistema' },
    { value: 'light', label: 'Claro' },
    { value: 'dark', label: 'Escuro' },
  ];
  protected readonly label = permissionLabel;
  protected readonly saving = signal(false);

  private readonly model = signal({ password: '', confirm: '' });
  protected readonly form = form(this.model, (p) => {
    required(p.password, { message: 'Informe a nova senha.' });
    validate(p.password, ({ value }) => {
      const issues = passwordIssues(value());
      return value() && issues.length ? { kind: 'weak', message: issues[0] } : undefined;
    });
    validate(p.confirm, ({ value, valueOf }) =>
      value() !== valueOf(p.password) ? { kind: 'mismatch', message: 'As senhas não coincidem.' } : undefined,
    );
  });

  protected readonly expires = computed(() => {
    const at = this.session.expiresAt();
    return at ? new Date(at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }) : '—';
  });

  protected async changePassword(event: Event): Promise<void> {
    event.preventDefault();
    const user = this.session.user();
    if (!user || this.saving()) return;
    this.form().markAsTouched();
    if (this.form().invalid()) {
      this.form().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(this.users.setPassword(user.id, this.model().password));
      this.model.set({ password: '', confirm: '' });
      this.form().reset();
      toast.success('Senha alterada');
    } catch (err) {
      toast.error(toApiError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
