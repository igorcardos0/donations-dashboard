import { Component, Injector, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideFolderKanban,
  lucideMonitorSmartphone,
  lucideMoon,
  lucidePause,
  lucidePlay,
  lucidePlus,
  lucideSearch,
  lucideSun,
  lucideUser,
} from '@ng-icons/lucide';
import { BrnCommand } from '@spartan-ng/brain/command';
import { HlmCommand, HlmCommandImports } from '@spartan-ng/helm/command';
import { HlmKbd } from '@spartan-ng/helm/kbd';
import { catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import type { IshLunaRecord } from '@core/models';
import { RecordsApi } from '@core/api-services/records.api';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { ProjectsStore } from '@core/project/projects.store';
import { LiveService } from '@core/realtime/live.service';
import { ThemeService } from '@core/theme/theme.service';
import { InstallService } from '@core/pwa/install.service';
import { donorName } from '@domain/record-rules';
import { formatMoney } from '@domain/money';
import { formatWall } from '@domain/dates';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ORG_NAV, projectNav } from './nav';
import { ProjectSwitch } from './project-switch';
import { NAV_ICONS } from './nav-icons';

/** Paleta de comandos (Ctrl/⌘+K): ir para, trocar projeto, ações e buscar doador. */
@Component({
  selector: 'app-command-palette',
  imports: [HlmCommandImports, HlmKbd, NgIcon],
  providers: [provideIcons({ ...NAV_ICONS, lucideSearch, lucideFolderKanban, lucideSun, lucideMoon, lucidePause, lucidePlay, lucidePlus, lucideUser, lucideMonitorSmartphone })],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <hlm-command-dialog
      [state]="open() ? 'open' : 'closed'"
      (stateChange)="setOpen($event === 'open')"
      title="Paleta de comandos"
      description="Navegue, troque de projeto ou busque um doador"
      dialogContentClass="w-[min(36rem,calc(100vw-2rem))] sm:max-w-xl text-start"
    >
      <hlm-command [filter]="filter" [(search)]="search">
        <hlm-command-input placeholder="Buscar página, projeto ou doador…" />
        <div hlmCommandList class="max-h-[60dvh] text-start">
          <!-- Estrutural (*hlmCommandEmptyState): só aparece quando nenhum item (página, projeto, ação ou doador) casa com a busca. -->
          <div *hlmCommandEmptyState hlmCommandEmpty>Nada encontrado.</div>

          @if (donors().length) {
            <div hlmCommandGroup>
              <div hlmCommandGroupLabel>Doadores em {{ projectName() }}</div>
              @for (r of donors(); track r.leadId) {
                <button hlmCommandItem [value]="'lead:' + r.leadId" (selected)="openDonor(r)">
                  <ng-icon name="lucideUser" />
                  <span class="min-w-0 flex-1 truncate">{{ name(r) }}</span>
                  <span class="text-muted-foreground text-xs">{{ money(r) }} · {{ date(r) }}</span>
                </button>
              }
            </div>
          }

          <div hlmCommandGroup>
            <div hlmCommandGroupLabel>Ir para</div>
            @for (item of pages(); track item.path) {
              <button hlmCommandItem [value]="'ir ' + item.label" (selected)="go(item.path)">
                <ng-icon [name]="item.icon" />
                {{ item.label }}
              </button>
            }
          </div>

          <div hlmCommandGroup>
            <div hlmCommandGroupLabel>Trocar de projeto</div>
            @for (p of projects(); track p.slug) {
              <button hlmCommandItem [value]="'projeto ' + p.name + ' ' + p.slug" (selected)="switchTo(p.slug)">
                <ng-icon name="lucideFolderKanban" />
                <span class="flex-1 truncate">{{ p.name }}</span>
                @if (!p.isActive) {
                  <span class="text-muted-foreground text-xs">inativo</span>
                }
              </button>
            }
          </div>

          <div hlmCommandGroup>
            <div hlmCommandGroupLabel>Ações</div>
            <button hlmCommandItem value="tema alternar claro escuro" (selected)="run(() => theme.toggle())">
              <ng-icon [name]="theme.resolved() === 'dark' ? 'lucideSun' : 'lucideMoon'" />
              Usar tema {{ theme.resolved() === 'dark' ? 'claro' : 'escuro' }}
            </button>
            <button hlmCommandItem value="pausar retomar tempo real atualização" (selected)="run(() => live.toggle())">
              <ng-icon [name]="live.paused() ? 'lucidePlay' : 'lucidePause'" />
              {{ live.paused() ? 'Retomar' : 'Pausar' }} atualização automática
            </button>
            @if (session.can('abrigos.create')) {
              <button hlmCommandItem value="novo projeto criar" (selected)="go('/projetos/novo')">
                <ng-icon name="lucidePlus" /> Novo projeto
              </button>
            }
            @if (install.available()) {
              <button hlmCommandItem value="instalar app aplicativo celular tela de início" (selected)="run(() => install.install())">
                <ng-icon name="lucideMonitorSmartphone" /> Instalar o app
              </button>
            }
          </div>
        </div>
        <!-- Atalhos de teclado: não servem para quem usa o dedo. -->
        <div class="text-muted-foreground flex items-center gap-3 border-t px-3 py-2 text-xs pointer-coarse:hidden">
          <span><kbd hlmKbd>↑</kbd> <kbd hlmKbd>↓</kbd> navegar</span>
          <span><kbd hlmKbd>Enter</kbd> abrir</span>
          <span class="ms-auto"><kbd hlmKbd>Esc</kbd> fechar</span>
        </div>
      </hlm-command>
    </hlm-command-dialog>
  `,
})
export class CommandPalette {
  protected readonly session = inject(SessionService);
  private readonly features = inject(RUNTIME_CONFIG).features;
  protected readonly theme = inject(ThemeService);
  protected readonly live = inject(LiveService);
  protected readonly install = inject(InstallService);
  private readonly router = inject(Router);
  private readonly store = inject(ProjectsStore);
  private readonly ctx = inject(ProjectContext);
  private readonly switcher = inject(ProjectSwitch);
  private readonly records = inject(RecordsApi);

  private readonly injector = inject(Injector);
  private readonly command = viewChild(HlmCommand, { read: BrnCommand });

  protected readonly open = signal(false);
  protected readonly search = signal('');
  protected readonly projects = this.store.sorted;
  protected readonly projectName = computed(() => this.ctx.project()?.name ?? 'projeto atual');

  protected readonly pages = computed(() => {
    const slug = this.ctx.slug() ?? this.ctx.lastUsed();
    const proj = slug
      ? projectNav(this.ctx.modules())
          .flatMap((i) => [i, ...(i.children ?? [])])
          .map((i) => ({ ...i, path: `/p/${slug}/${i.path}` }))
      : [];
    const org = ORG_NAV.flatMap((i) => (i.children?.length ? i.children : [i]));
    return [...proj, ...org].filter((i) => this.session.canAny(i.anyOf) && (!i.feature || this.features[i.feature]));
  });

  /** Busca de doador no projeto atual (3+ caracteres). */
  protected readonly donors = toSignal(
    toObservable(this.search).pipe(
      map((s) => s.trim()),
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((term) => {
        const slug = this.ctx.slug();
        if (term.length < 3 || !slug || !this.session.can('registros.view')) return of([]);
        return this.records.query(slug, { page: 1, pageSize: 5, search: term, includeFacets: false }).pipe(
          map((r) => r.records),
          catchError(() => of([])),
          startWith([] as IshLunaRecord[]),
        );
      }),
    ),
    { initialValue: [] as IshLunaRecord[] },
  );

  constructor() {
    // Os doadores chegam depois da digitação (debounce + requisição), sem mudar a busca, e o
    // BrnCommand só reposiciona o item ativo quando a busca muda. Sem isto, o ativo ficava num
    // item escondido (ou já destruído) e o Enter executava esse item em vez de abrir o doador.
    effect(() => {
      const cmd = this.command();
      if (!cmd) return;
      const items = cmd.items();
      untracked(() =>
        afterNextRender(
          () => {
            const active = cmd.keyManager.activeItem;
            if (!active || !items.includes(active) || !active.visible()) cmd.keyManager.setFirstItemActive();
          },
          { injector: this.injector },
        ),
      );
    });
  }

  /** Resultados de doador sempre aparecem (já vêm filtrados do backend). */
  protected readonly filter = (value: string, search: string) =>
    value.startsWith('lead:') || value.toLowerCase().includes(search.trim().toLowerCase());

  protected onKey(e: KeyboardEvent): void {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.setOpen(!this.open());
    }
  }

  setOpen(v: boolean): void {
    this.open.set(v);
    if (!v) this.search.set('');
  }

  protected go(path: string): void {
    this.setOpen(false);
    void this.router.navigateByUrl(path);
  }

  protected switchTo(slug: string): void {
    this.setOpen(false);
    void this.switcher.go(slug);
  }

  protected run(fn: () => void): void {
    fn();
    this.setOpen(false);
  }

  protected openDonor(r: IshLunaRecord): void {
    const slug = this.ctx.slug();
    this.setOpen(false);
    void this.router.navigate(['/p', slug, 'doacoes'], { queryParams: { lead: r.leadId, q: r.leadId, p: 'max' } });
  }

  protected name(r: IshLunaRecord) {
    return donorName(r);
  }
  protected money(r: IshLunaRecord) {
    return r.amount ? formatMoney(Number(r.amount), r.currency) : '—';
  }
  protected date(r: IshLunaRecord) {
    return formatWall(r.data, 'datetime');
  }
}
