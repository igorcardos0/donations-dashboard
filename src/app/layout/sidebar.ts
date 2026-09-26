import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type IsActiveMatchOptions, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { HlmSidebarImports } from '@spartan-ng/helm/sidebar';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { ProjectsStore } from '@core/project/projects.store';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ORG_NAV, type NavItem, projectNav } from './nav';
import { NAV_ICONS } from './nav-icons';

@Component({
  selector: 'app-sidebar',
  imports: [HlmSidebarImports, NgIcon, RouterLink, RouterLinkActive],
  providers: [provideIcons(NAV_ICONS)],
  template: `
    <hlm-sidebar collapsible="icon" srOnlySheetTitle="Menu" srOnlySheetDescription="Navegação do painel">
      <div hlmSidebarHeader class="h-14 justify-center border-b px-3 group-data-[collapsible=icon]:px-2">
        <a routerLink="/" class="flex items-center gap-2 overflow-hidden" aria-label="Painel SOS — início">
          <span class="bg-brand text-brand-foreground flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold">S</span>
          <span class="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span class="truncate text-sm font-semibold">Painel SOS</span>
            <span class="text-muted-foreground truncate text-xs">Lusa Brasil</span>
          </span>
        </a>
      </div>

      <div hlmSidebarContent>
        @if (projectBase(); as base) {
          @if (projectItems().length) {
            <div hlmSidebarGroup>
              <div hlmSidebarGroupLabel class="truncate">{{ projectName() }}</div>
              <ul hlmSidebarMenu>
                @for (item of projectItems(); track item.path) {
                  <li hlmSidebarMenuItem>
                    <a
                      hlmSidebarMenuButton
                      [routerLink]="base + item.path"
                      routerLinkActive
                      #rla="routerLinkActive"
                      [queryParams]="carry()"
                      [routerLinkActiveOptions]="item.exact ? exactMatch : subsetMatch"
                      [isActive]="rla.isActive"
                      [attr.aria-current]="rla.isActive ? 'page' : null"
                      [tooltip]="item.label"
                      [class]="rla.isActive ? activeClass : ''"
                    >
                      <ng-icon [name]="item.icon" />
                      <span>{{ item.label }}</span>
                    </a>
                    @if (item.children?.length) {
                      <ul hlmSidebarMenuSub>
                        @for (child of item.children; track child.path) {
                          <li hlmSidebarMenuSubItem>
                            <a
                              hlmSidebarMenuSubButton
                              [routerLink]="base + child.path"
                              [queryParams]="carry()"
                              routerLinkActive
                              #crla="routerLinkActive"
                              [isActive]="crla.isActive"
                            >
                              <span>{{ child.label }}</span>
                            </a>
                          </li>
                        }
                      </ul>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        }

        @if (orgItems().length) {
          <div hlmSidebarGroup>
            <div hlmSidebarGroupLabel>Organização</div>
            <ul hlmSidebarMenu>
              @for (item of orgItems(); track item.path) {
                <li hlmSidebarMenuItem>
                  <a
                    hlmSidebarMenuButton
                    [routerLink]="item.path"
                    routerLinkActive
                    #rla="routerLinkActive"
                    [routerLinkActiveOptions]="subsetMatch"
                    [isActive]="rla.isActive"
                    [attr.aria-current]="rla.isActive ? 'page' : null"
                    [tooltip]="item.label"
                    [class]="rla.isActive ? activeClass : ''"
                  >
                    <ng-icon [name]="item.icon" />
                    <span>{{ item.label }}</span>
                  </a>
                  @if (item.children?.length) {
                    <ul hlmSidebarMenuSub>
                      @for (child of item.children; track child.path) {
                        <li hlmSidebarMenuSubItem>
                          <a hlmSidebarMenuSubButton [routerLink]="child.path" routerLinkActive #crla="routerLinkActive" [isActive]="crla.isActive">
                            <span>{{ child.label }}</span>
                          </a>
                        </li>
                      }
                    </ul>
                  }
                </li>
              }
            </ul>
          </div>
        }
      </div>
      <button hlmSidebarRail aria-label="Recolher ou expandir menu"></button>
    </hlm-sidebar>
  `,
})
export class AppSidebar {
  private readonly session = inject(SessionService);
  private readonly features = inject(RUNTIME_CONFIG).features;
  private readonly ctx = inject(ProjectContext);
  private readonly store = inject(ProjectsStore);
  private readonly router = inject(Router);

  protected readonly exactMatch: IsActiveMatchOptions = { paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };
  protected readonly subsetMatch: IsActiveMatchOptions = { paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };

  /** O período (e o fuso do dia) acompanha a navegação entre as telas do projeto. */
  protected readonly carry = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.periodParams()),
    ),
    { initialValue: this.periodParams() },
  );

  private periodParams(): Record<string, string> {
    const qp = this.router.parseUrl(this.router.url).queryParams;
    const out: Record<string, string> = {};
    for (const k of ['p', 'de', 'ate', 'fuso']) if (qp[k]) out[k] = String(qp[k]);
    return out;
  }

  /** Faixa vermelha da marca no item ativo (único uso da cor da marca na navegação). */
  protected readonly activeClass = 'relative before:bg-brand before:absolute before:inset-y-1.5 before:-left-2 before:w-0.5 before:rounded-full';

  private readonly currentSlug = computed(() => this.ctx.slug() ?? this.ctx.lastUsed() ?? this.store.sorted()[0]?.slug ?? null);
  protected readonly projectBase = computed(() => (this.currentSlug() ? `/p/${this.currentSlug()}/` : null));
  protected readonly projectName = computed(() => this.store.bySlug(this.currentSlug())?.name ?? 'Projeto');

  protected readonly projectItems = computed(() => this.allowed(projectNav(this.ctx.modules())));
  protected readonly orgItems = computed(() => this.allowed(ORG_NAV));

  private allowed(items: NavItem[]): NavItem[] {
    this.session.user();
    return items
      .filter((i) => this.session.canAny(i.anyOf) && (!i.feature || this.features[i.feature]))
      .map((i) => ({ ...i, children: i.children?.filter((c) => this.session.canAny(c.anyOf)) }));
  }
}
