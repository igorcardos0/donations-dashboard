import { Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCircleCheck,
  lucideCircleMinus,
  lucideEllipsis,
  lucideKeyRound,
  lucidePencil,
  lucidePlus,
  lucideSearch,
  lucideShieldCheck,
  lucideTrash2,
  lucideUsers,
} from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { firstValueFrom } from 'rxjs';
import type { PanelUser, PermissionGroup } from '@core/models';
import { UsersApi } from '@core/api-services/users.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectsStore } from '@core/project/projects.store';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { type AccessContext, UserAccessDialog, UserDialog, UserPasswordDialog } from './user-dialogs';

/** Equipe: usuários, permissões e acesso por projeto. */
@Component({
  selector: 'app-team-page',
  imports: [HlmButton, HlmDropdownMenuImports, HlmInput, HlmSkeleton, HlmSwitch, NgIcon, PageHeader, EmptyState, ErrorState],
  providers: [
    provideIcons({
      lucidePlus,
      lucideSearch,
      lucidePencil,
      lucideShieldCheck,
      lucideKeyRound,
      lucideTrash2,
      lucideEllipsis,
      lucideCircleCheck,
      lucideCircleMinus,
      lucideUsers,
    }),
  ],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header title="Equipe" description="Quem acessa o painel, o que pode fazer e em quais projetos. A própria senha se troca em Minha conta.">
      @if (session.can('usuarios.create')) {
        <button hlmBtn type="button" (click)="edit(null)"><ng-icon name="lucidePlus" /> Novo usuário</button>
      }
    </app-page-header>

    <div class="flex flex-wrap items-center gap-3">
      <div class="relative min-w-[14rem] flex-1 sm:max-w-sm">
        <ng-icon name="lucideSearch" class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
        <input hlmInput type="search" class="w-full ps-8" placeholder="Buscar por nome ou e-mail" aria-label="Buscar usuários" [value]="query()" (input)="query.set($any($event.target).value)" />
      </div>
      <label class="text-muted-foreground flex items-center gap-2 text-sm">
        <hlm-switch [checked]="showInactive()" (checkedChange)="showInactive.set(!!$event)" aria-label="Mostrar inativos" />
        Mostrar inativos ({{ inactiveCount() }})
      </label>
    </div>

    @if (status() === 'error') {
      <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
    } @else if (status() === 'loading') {
      <hlm-skeleton class="h-64 w-full rounded-xl" />
    } @else if (!visible().length) {
      <div class="rounded-xl border"><app-empty-state icon="lucideUsers" title="Nenhum usuário encontrado" /></div>
    } @else {
      <div class="ring-foreground/10 relative hidden overflow-x-auto rounded-xl ring-1 md:block">
        <table class="w-full min-w-[44rem] text-sm">
          <caption class="sr-only">Usuários do painel</caption>
          <thead class="bg-muted/40">
            <tr class="text-muted-foreground text-left text-xs">
              <th scope="col" class="px-4 py-2.5 font-medium">Pessoa</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Acesso</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Projetos</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Status</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Último acesso</th>
              <th scope="col" class="px-4 py-2.5"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            @for (u of visible(); track u.id) {
              <tr class="border-t" [class.text-muted-foreground]="!u.isActive">
                <th scope="row" class="px-4 py-3 text-left font-normal">
                  <span class="block font-medium">{{ u.name || '—' }}@if (u.id === me()?.id) { <span class="text-muted-foreground ms-1 text-xs font-normal">(você)</span> }</span>
                  <span class="text-muted-foreground text-xs">{{ u.email }}</span>
                </th>
                <td class="px-4 py-3">
                  @if (u.isAdmin) {
                    <span class="inline-flex items-center gap-1 font-medium"><ng-icon name="lucideShieldCheck" aria-hidden="true" /> Administrador</span>
                  } @else {
                    {{ u.permissions.length }} permiss{{ u.permissions.length === 1 ? 'ão' : 'ões' }}
                  }
                </td>
                <td class="max-w-[16rem] px-4 py-3">{{ projectsText(u) }}</td>
                <td class="px-4 py-3">
                  <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium" [class]="u.isActive ? 'bg-status-good/12 text-status-good-text' : 'bg-muted text-muted-foreground'">
                    <ng-icon [name]="u.isActive ? 'lucideCircleCheck' : 'lucideCircleMinus'" class="text-[12px]" aria-hidden="true" />{{ u.isActive ? 'Ativo' : 'Inativo' }}
                  </span>
                </td>
                <td class="px-4 py-3 whitespace-nowrap">{{ lastLogin(u) }}</td>
                <td class="px-4 py-3 text-right">
                  @if (hasActions()) {
                    <button hlmBtn variant="ghost" size="icon-sm" type="button" [attr.aria-label]="'Ações para ' + u.email" [hlmDropdownMenuTrigger]="menu" [hlmDropdownMenuTriggerData]="{ $implicit: u }" align="end">
                      <ng-icon name="lucideEllipsis" />
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- Celular: um card por pessoa, com as ações à vista (na tabela ficavam fora da tela). -->
      <ul class="flex flex-col gap-3 md:hidden" aria-label="Usuários do painel">
        @for (u of visible(); track u.id) {
          <li class="bg-card ring-foreground/10 flex flex-col gap-2 rounded-xl p-4 text-sm ring-1" [class.text-muted-foreground]="!u.isActive">
            <div class="flex items-start gap-2">
              <div class="min-w-0 flex-1">
                <p class="font-medium break-words">
                  {{ u.name || '—' }}@if (u.id === me()?.id) { <span class="text-muted-foreground ms-1 text-xs font-normal">(você)</span> }
                </p>
                <p class="text-muted-foreground text-xs break-all">{{ u.email }}</p>
              </div>
              @if (hasActions()) {
                <button hlmBtn variant="ghost" size="icon" type="button" class="-me-2 -mt-1" [attr.aria-label]="'Ações para ' + u.email" [hlmDropdownMenuTrigger]="menu" [hlmDropdownMenuTriggerData]="{ $implicit: u }" align="end">
                  <ng-icon name="lucideEllipsis" />
                </button>
              }
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium" [class]="u.isActive ? 'bg-status-good/12 text-status-good-text' : 'bg-muted text-muted-foreground'">
                <ng-icon [name]="u.isActive ? 'lucideCircleCheck' : 'lucideCircleMinus'" class="text-[12px]" aria-hidden="true" />{{ u.isActive ? 'Ativo' : 'Inativo' }}
              </span>
              @if (u.isAdmin) {
                <span class="inline-flex items-center gap-1 font-medium"><ng-icon name="lucideShieldCheck" aria-hidden="true" /> Administrador</span>
              } @else {
                <span>{{ u.permissions.length }} permiss{{ u.permissions.length === 1 ? 'ão' : 'ões' }}</span>
              }
            </div>
            <dl class="text-muted-foreground grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
              <dt>Projetos</dt>
              <dd class="text-foreground">{{ projectsText(u) }}</dd>
              <dt>Último acesso</dt>
              <dd class="text-foreground">{{ lastLogin(u) }}</dd>
            </dl>
          </li>
        }
      </ul>
    }

    <ng-template #menu let-u>
      <hlm-dropdown-menu class="w-56">
        @if (session.can('usuarios.edit')) {
          <button hlmDropdownMenuItem (triggered)="edit(u)"><ng-icon name="lucidePencil" /> Editar</button>
        }
        @if (session.isAdmin()) {
          <button hlmDropdownMenuItem [disabled]="u.isAdmin" (triggered)="access(u)">
            <ng-icon name="lucideShieldCheck" /> Permissões e projetos
          </button>
          @if (u.isAdmin) {
            <!-- Fora do item desabilitado (que fica com 50% de opacidade): é a única explicação e precisa ser legível. -->
            <p class="text-muted-foreground px-1.5 pb-1 ps-7 text-xs">Administrador já tem acesso a tudo.</p>
          }
        }
        @if (canResetOthers() && u.id !== me()?.id) {
          <button hlmDropdownMenuItem (triggered)="password(u)"><ng-icon name="lucideKeyRound" /> Redefinir senha</button>
        }
        @if (session.can('usuarios.delete') && u.id !== me()?.id) {
          <hlm-dropdown-menu-separator />
          <button hlmDropdownMenuItem variant="destructive" (triggered)="remove(u)"><ng-icon name="lucideTrash2" /> Excluir</button>
        }
      </hlm-dropdown-menu>
    </ng-template>
  `,
})
export class TeamPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(UsersApi);
  private readonly projects = inject(ProjectsStore);
  private readonly dialog = inject(HlmDialogService);
  private readonly confirm = inject(ConfirmService);

  protected readonly users = signal<PanelUser[]>([]);
  private readonly catalog = signal<PermissionGroup[]>([]);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<ApiError | null>(null);
  protected readonly query = signal('');
  protected readonly showInactive = signal(false);

  protected readonly me = this.session.user;
  protected readonly canResetOthers = computed(() => this.session.can('usuarios.password'));
  protected readonly hasActions = computed(
    () => this.session.canAny(['usuarios.edit', 'usuarios.delete', 'usuarios.password']) || this.session.isAdmin(),
  );
  protected readonly inactiveCount = computed(() => this.users().filter((u) => !u.isActive).length);
  protected readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.users()
      .filter((u) => this.showInactive() || u.isActive)
      .filter((u) => !q || u.email.toLowerCase().includes(q) || (u.name ?? '').toLowerCase().includes(q));
  });
  private readonly projectNames = computed(() => new Map(this.projects.items().filter((p) => p.funnel).map((p) => [p.funnel!.id, p.name])));

  constructor() {
    void this.load();
    void this.projects.ensureLoaded();
  }

  async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.users.set(await firstValueFrom(this.api.list()));
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  protected projectsText(u: PanelUser): string {
    if (u.isAdmin) return 'Todos';
    if (!u.funnelIds.length) return 'Nenhum';
    return u.funnelIds.map((id) => this.projectNames().get(id) ?? `#${id}`).join(', ');
  }

  protected lastLogin(u: PanelUser): string {
    return u.lastLoginAt
      ? new Date(u.lastLoginAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
      : 'Nunca';
  }

  protected async edit(user: PanelUser | null): Promise<void> {
    const ref = this.dialog.open<PanelUser | undefined, { user: PanelUser | null; meIsAdmin: boolean }>(UserDialog, {
      context: { user, meIsAdmin: this.session.isAdmin() },
      contentClass: 'sm:max-w-md',
    });
    const saved = await firstValueFrom(ref.closed$);
    if (!saved) return;
    toast.success(user ? 'Usuário salvo' : `Usuário ${saved.email} criado`);
    await this.load();
    // Sem permissões, a pessoa não vê nada: já oferece o passo seguinte.
    if (!user && !saved.isAdmin && this.session.isAdmin()) await this.access(saved);
  }

  protected async access(user: PanelUser): Promise<void> {
    if (!this.catalog().length) {
      try {
        this.catalog.set(await firstValueFrom(this.api.permissionsCatalog()));
      } catch (err) {
        toast.error(toApiError(err).message);
        return;
      }
    }
    const projects = this.projects
      .items()
      .filter((p) => p.funnel)
      .map((p) => ({ id: p.funnel!.id, name: p.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const ref = this.dialog.open<PanelUser | undefined, AccessContext>(UserAccessDialog, {
      context: { user, catalog: this.catalog(), projects },
      contentClass: 'sm:max-w-2xl',
    });
    if (await firstValueFrom(ref.closed$)) {
      toast.success('Acesso salvo');
      await this.load();
    }
  }

  protected async password(user: PanelUser): Promise<void> {
    const ref = this.dialog.open<boolean, { user: PanelUser }>(UserPasswordDialog, { context: { user }, contentClass: 'sm:max-w-md' });
    if (await firstValueFrom(ref.closed$)) toast.success(`Senha de ${user.email} redefinida`);
  }

  protected async remove(user: PanelUser): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Excluir ${user.name || user.email}?`,
      description: 'A pessoa perde o acesso na hora. Para só bloquear, prefira desativar em Editar.',
      confirmLabel: 'Excluir usuário',
      destructive: true,
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(user.id));
      toast.success('Usuário excluído');
      await this.load();
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }
}
