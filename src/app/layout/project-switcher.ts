import { Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideChevronsUpDown, lucideFolderKanban, lucidePlus } from '@ng-icons/lucide';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCommandImports } from '@spartan-ng/helm/command';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { ProjectContext } from '@core/project/project-context';
import { ProjectsStore } from '@core/project/projects.store';
import { SessionService } from '@core/auth/session.service';
import { ProjectSwitch } from './project-switch';

/** Seletor de projeto no topo (estilo "workspace switcher"). */
@Component({
  selector: 'app-project-switcher',
  imports: [HlmButton, HlmCommandImports, HlmPopoverImports, NgIcon, RouterLink],
  providers: [provideIcons({ lucideChevronsUpDown, lucideCheck, lucideFolderKanban, lucidePlus })],
  // Encolhe antes dos outros itens do topo: em 320 px o nome é o que cede.
  host: { class: 'flex min-w-0' },
  template: `
    <hlm-popover class="flex min-w-0" align="start" [state]="open() ? 'open' : 'closed'" (stateChanged)="open.set($event === 'open')">
      <button
        hlmBtn
        hlmPopoverTrigger
        variant="ghost"
        class="h-9 max-w-full min-w-0 shrink gap-2 px-2 sm:max-w-[16rem]"
        aria-label="Trocar de projeto"
        [attr.aria-expanded]="open()"
      >
        <!-- No celular o espaço vai para o nome: as iniciais só a partir de sm. -->
        <span class="bg-muted text-foreground hidden size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold sm:flex" aria-hidden="true">
          {{ initials() }}
        </span>
        <span class="flex min-w-0 flex-1 flex-col items-start leading-tight">
          <span class="max-w-full truncate text-sm font-medium">{{ current()?.name ?? 'Selecionar projeto' }}</span>
        </span>
        @if (current(); as p) {
          <span class="text-muted-foreground border-border hidden rounded border px-1 text-[10px] font-medium sm:inline">{{ p.region }}</span>
        }
        <ng-icon name="lucideChevronsUpDown" class="text-muted-foreground shrink-0" />
      </button>
      <hlm-popover-content *hlmPopoverPortal="let ctx" class="w-72 p-0">
        <hlm-command>
          <hlm-command-input placeholder="Buscar projeto…" />
          <div hlmCommandList class="max-h-80">
            <!-- Estrutural (*hlmCommandEmptyState): só aparece quando a busca não acha nenhum item. -->
            <div *hlmCommandEmptyState hlmCommandEmpty>Nenhum projeto encontrado.</div>
            <div hlmCommandGroup>
              <div hlmCommandGroupLabel>Ativos</div>
              @for (p of active(); track p.slug) {
                <button hlmCommandItem [value]="p.name + ' ' + p.slug" (selected)="select(p.slug)">
                  <span class="min-w-0 flex-1 truncate">{{ p.name }}</span>
                  <span class="text-muted-foreground text-[10px]">{{ p.region }}</span>
                  @if (p.slug === ctx_.slug()) {
                    <ng-icon name="lucideCheck" />
                  }
                </button>
              }
            </div>
            @if (inactive().length) {
              <div hlmCommandGroup>
                <div hlmCommandGroupLabel>Inativos</div>
                @for (p of inactive(); track p.slug) {
                  <button hlmCommandItem [value]="p.name + ' ' + p.slug" (selected)="select(p.slug)">
                    <span class="text-muted-foreground min-w-0 flex-1 truncate">{{ p.name }}</span>
                    @if (p.slug === ctx_.slug()) {
                      <ng-icon name="lucideCheck" />
                    }
                  </button>
                }
              </div>
            }
          </div>
          @if (session.can('abrigos.view')) {
            <div class="border-t p-1">
              <a hlmBtn variant="ghost" size="sm" class="w-full justify-start" routerLink="/projetos" (click)="open.set(false)">
                <ng-icon name="lucideFolderKanban" /> Ver todos os projetos
              </a>
            </div>
          }
        </hlm-command>
      </hlm-popover-content>
    </hlm-popover>
  `,
})
export class ProjectSwitcher {
  protected readonly ctx_ = inject(ProjectContext);
  protected readonly session = inject(SessionService);
  private readonly store = inject(ProjectsStore);
  private readonly switcher = inject(ProjectSwitch);

  protected readonly open = signal(false);
  protected readonly current = computed(() => this.store.bySlug(this.ctx_.slug() ?? this.ctx_.lastUsed()));
  protected readonly active = computed(() => this.store.sorted().filter((p) => p.isActive));
  protected readonly inactive = computed(() => this.store.sorted().filter((p) => !p.isActive));
  protected readonly initials = computed(() =>
    (this.current()?.name ?? '?')
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || '?',
  );

  protected select(slug: string): void {
    this.open.set(false);
    if (slug !== this.ctx_.slug()) void this.switcher.go(slug);
  }
}
