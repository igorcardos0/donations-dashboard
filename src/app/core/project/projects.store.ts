import { Service, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Funnel } from '@core/models';
import { ClarityApi } from '../api-services/clarity.api';
import { SentinelApi } from '../api-services/sentinel.api';
import { FunnelsApi } from '../api-services/funnels.api';
import { type ApiError, toApiError } from '../api/api-error';
import { SessionService } from '../auth/session.service';

export interface ProjectItem {
  slug: string;
  name: string;
  isActive: boolean;
  region: 'BR' | 'US';
  /** null quando o usuário só tem a lista mínima (/metrics/funnels). */
  funnel: Funnel | null;
}

function toItem(f: Funnel): ProjectItem {
  return { slug: f.slug, name: f.name, isActive: f.isActive, region: f.donationRegionUs ? 'US' : 'BR', funnel: f };
}

/**
 * Projetos visíveis ao usuário. GET /funnels exige `abrigos.view`; sem ela,
 * cai para GET /metrics/funnels (só slug e nome).
 */
@Service()
export class ProjectsStore {
  private readonly api = inject(FunnelsApi);
  private readonly clarity = inject(ClarityApi);
  private readonly sentinel = inject(SentinelApi);
  private readonly session = inject(SessionService);

  readonly items = signal<ProjectItem[]>([]);
  readonly status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly error = signal<ApiError | null>(null);
  readonly sorted = computed(() =>
    [...this.items()].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, 'pt-BR')),
  );
  private inflight: Promise<void> | null = null;

  bySlug(slug: string | null | undefined): ProjectItem | null {
    return slug ? (this.items().find((p) => p.slug === slug) ?? null) : null;
  }

  ensureLoaded(): Promise<void> {
    if (this.status() === 'ready') return Promise.resolve();
    return this.load();
  }

  load(): Promise<void> {
    this.inflight ??= this.fetch().finally(() => (this.inflight = null));
    return this.inflight;
  }

  /** Atualiza um projeto na lista depois de uma edição. */
  upsert(funnel: Funnel): void {
    this.items.update((list) => {
      const i = list.findIndex((p) => p.slug === funnel.slug);
      if (i < 0) return [...list, toItem(funnel)];
      const next = [...list];
      next[i] = toItem(funnel);
      return next;
    });
  }

  remove(slug: string): void {
    this.items.update((list) => list.filter((p) => p.slug !== slug));
  }

  reset(): void {
    this.items.set([]);
    this.status.set('idle');
  }

  private async fetch(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    try {
      if (this.session.canAny(['abrigos.view', 'registros.view'])) {
        this.items.set((await firstValueFrom(this.api.list())).map(toItem));
      } else if (this.session.can('metricas.view')) {
        const list = await firstValueFrom(this.api.listForMetrics());
        this.items.set(list.map((f) => ({ slug: f.slug, name: f.name, isActive: true, region: 'BR', funnel: null })));
      } else if (this.session.can('clarity.view')) {
        const list = await firstValueFrom(this.clarity.projects());
        this.items.set(list.map((f) => ({ slug: f.slug, name: f.name, isActive: true, region: 'BR', funnel: null })));
      } else if (this.session.can('alertas.view')) {
        const { projects } = await firstValueFrom(this.sentinel.status());
        this.items.set(projects.map((f) => ({ slug: f.slug, name: f.name, isActive: true, region: 'BR', funnel: null })));
      } else {
        this.items.set([]);
      }
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }
}
