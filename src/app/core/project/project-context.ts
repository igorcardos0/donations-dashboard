import { Service, computed, inject, signal } from '@angular/core';
import type { ProjectModules } from '@core/models';
import { resolveModules } from '@domain/project-modules';
import { ProjectsStore } from './projects.store';

const LAST_KEY = 'ui:lastProject';

/** Projeto atual (rotas /p/:slug/...). */
@Service()
export class ProjectContext {
  private readonly store = inject(ProjectsStore);

  readonly slug = signal<string | null>(null);
  readonly project = computed(() => this.store.bySlug(this.slug()));
  readonly funnel = computed(() => this.project()?.funnel ?? null);
  readonly modules = computed<ProjectModules>(() => resolveModules(this.funnel() ?? (this.slug() ? { slug: this.slug()!, modules: null } : null)));
  readonly region = computed(() => this.project()?.region ?? 'BR');
  readonly currency = computed(() => (this.region() === 'US' ? 'USD' : 'BRL'));
  /** Fuso do dashboard da Utmify (horas). */
  readonly utmifyOffset = computed(() => this.funnel()?.utmifyDashboardTimezone ?? -3);

  set(slug: string): void {
    this.slug.set(slug);
    try {
      localStorage.setItem(LAST_KEY, slug);
    } catch {
      /* ignore */
    }
  }

  lastUsed(): string | null {
    try {
      return localStorage.getItem(LAST_KEY);
    } catch {
      return null;
    }
  }
}
