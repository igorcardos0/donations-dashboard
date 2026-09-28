import { Component, computed, effect, inject, input, signal, untracked, viewChildren } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRadar, lucideRefreshCw } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { firstValueFrom } from 'rxjs';
import type { SentinelChannel, SentinelProjectWatch, SentinelSettingsResponse, SentinelWatchKey } from '@core/models';
import { SentinelApi } from '@core/api-services/sentinel.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { RUNTIME_CONFIG } from '@core/config/runtime-config';
import { ProjectsStore } from '@core/project/projects.store';
import { SentinelStore } from '@core/sentinel/sentinel.store';
import { type HasUnsavedChanges, trackUnsavedChanges } from '@core/state/unsaved-changes';
import { PageHeader } from '@shared/ui/page-header';
import { EmptyState, ErrorState } from '@shared/ui/states';
import { WatchMaster } from './watch-master';
import { WatchProject } from './watch-project';

/**
 * "O que vigiar" (Alertas): para cada projeto, o que a Sentinela olha e o que
 * vai para o Telegram; e, na chave mestra, liga/desliga, horário silencioso e
 * erros da API. ?projeto= abre aquele projeto já expandido.
 */
@Component({
  selector: 'app-watch-page',
  imports: [HlmButton, HlmSkeleton, NgIcon, PageHeader, EmptyState, ErrorState, WatchMaster, WatchProject],
  providers: [provideIcons({ lucideRadar, lucideRefreshCw })],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-page-header
      title="O que vigiar"
      description="Escolha, projeto por projeto, o que a Sentinela olha e o que vai para o Telegram. O que fica no painel aparece em Alertas, sem mensagem no grupo."
    >
      @if (supported) {
        <button hlmBtn variant="outline" type="button" [disabled]="loading()" (click)="load()">
          <ng-icon name="lucideRefreshCw" [class.animate-spin]="loading()" /> Atualizar
        </button>
      }
    </app-page-header>

    @if (!supported) {
      <div class="rounded-xl border">
        <app-empty-state
          icon="lucideRadar"
          title="Sentinela ainda não está no servidor"
          description="O vigia de pagamentos sobe com a atualização do backend (docs/futuro/03). Depois é só ligar a opção sentinel no config.json."
        />
      </div>
    } @else if (response(); as r) {
      @if (error()) {
        <app-error-state [compact]="true" [error]="error()" (retry)="load()" />
      }
      <app-watch-master [response]="r" (saved)="apply($event)" />

      <section class="flex flex-col gap-3" aria-labelledby="wp-projects">
        <div>
          <h2 id="wp-projects" class="text-base font-semibold">Projetos</h2>
          @if (r.watch) {
            <p class="text-muted-foreground text-sm">
              <strong class="text-foreground font-medium">Desligado</strong>: não é vigiado.
              <strong class="text-foreground font-medium">Painel</strong>: aparece em Alertas, sem mensagem.
              <strong class="text-foreground font-medium">Telegram</strong>: aparece em Alertas e manda mensagem no grupo.
            </p>
          }
        </div>
        @for (p of projects(); track p.slug) {
          <app-watch-project
            [project]="p"
            [watch]="r.watch ?? null"
            [masterOn]="r.settings.global.enabled"
            [canEdit]="canEdit()"
            [expanded]="expanded().has(p.slug)"
            (toggleExpanded)="toggle(p.slug)"
            (saved)="apply($event)"
          />
        } @empty {
          <p class="text-muted-foreground text-sm">Nenhum projeto ativo para vigiar.</p>
        }
      </section>
    } @else if (error()) {
      <div class="rounded-xl border"><app-error-state [error]="error()" (retry)="load()" /></div>
    } @else {
      <div class="flex flex-col gap-4" aria-busy="true" aria-label="Carregando o que vigiar">
        <hlm-skeleton class="h-32 rounded-xl" />
        <hlm-skeleton class="h-20 rounded-xl" />
        <hlm-skeleton class="h-20 rounded-xl" />
      </div>
    }
  `,
})
export class WatchPage implements HasUnsavedChanges {
  /** ?projeto= (vindo de outra aba ou de um link): já abre esse projeto. */
  readonly projeto = input<string>();

  private readonly api = inject(SentinelApi);
  private readonly session = inject(SessionService);
  private readonly projectsStore = inject(ProjectsStore);
  private readonly store = inject(SentinelStore);
  protected readonly supported = inject(RUNTIME_CONFIG).features.sentinel;

  protected readonly response = signal<SentinelSettingsResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  private readonly cards = viewChildren(WatchProject);

  protected readonly canEdit = computed(() => this.session.can('alertas.edit'));

  /**
   * Projetos da tela. Backend sem o "O que vigiar": monta a lista com o que
   * existe (projetos ativos + o liga/desliga), e cada cartão só liga e desliga.
   */
  protected readonly projects = computed<SentinelProjectWatch[]>(() => {
    const r = this.response();
    if (!r) return [];
    if (r.watch) return r.watch.projects;
    return this.projectsStore
      .sorted()
      .filter((p) => p.isActive)
      .map((p) => ({
        slug: p.slug,
        name: p.name,
        enabled: r.settings.projects.find((x) => x.slug === p.slug)?.enabled ?? true,
        onlyActiveCampaign: false,
        channels: {} as Record<SentinelWatchKey, SentinelChannel>,
        campaign: null,
        updatedBy: null,
        updatedAt: null,
      }));
  });

  constructor() {
    trackUnsavedChanges(this);
    if (this.supported) void this.load();
    // Chegou com ?projeto=: abre esse projeto e rola até ele (uma vez).
    let opened = false;
    effect(() => {
      const slug = this.projeto();
      if (opened || !slug || !this.projects().some((p) => p.slug === slug)) return;
      opened = true;
      untracked(() => this.expanded.update((s) => new Set(s).add(slug)));
      setTimeout(() => document.getElementById(`vigiar-${slug}`)?.scrollIntoView({ block: 'start' }));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.cards().some((c) => c.dirty());
  }

  protected toggle(slug: string): void {
    this.expanded.update((s) => {
      const next = new Set(s);
      if (!next.delete(slug)) next.add(slug);
      return next;
    });
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.apply(await firstValueFrom(this.api.settings()), false);
    } catch (err) {
      this.error.set(toApiError(err));
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Troca o estado pela resposta do servidor. Projeto que não mudou mantém o
   * mesmo objeto, para o rascunho aberto dele não ser recalculado à toa.
   */
  protected apply(next: SentinelSettingsResponse, refreshStore = true): void {
    const before = new Map((this.response()?.watch?.projects ?? []).map((p) => [p.slug, p]));
    const projects = next.watch?.projects.map((p) => {
      const old = before.get(p.slug);
      return old && JSON.stringify(old) === JSON.stringify(p) ? old : p;
    });
    this.response.set(next.watch && projects ? { ...next, watch: { ...next.watch, projects } } : next);
    // Sino, faixa de crítico e farol leem do store: alertas encerrados saem já, sem esperar 60 s.
    if (refreshStore) void this.store.refresh();
  }
}
