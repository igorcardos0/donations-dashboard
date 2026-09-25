import { Service, inject } from '@angular/core';
import { type Params, Router } from '@angular/router';
import { toast } from '@spartan-ng/brain/sonner';
import { ProjectsStore } from '@core/project/projects.store';
import { UnsavedChanges } from '@core/state/unsaved-changes';
import { resolveModules } from '@domain/project-modules';
import { PORTABLE_KEYS, URL_KEYS } from '@domain/records-filters';

const PORTABLE_URL_KEYS = new Set<string>(PORTABLE_KEYS.map((k) => URL_KEYS[k]));

/**
 * Troca de projeto mantendo a tela atual e os filtros "portáveis" (visão,
 * período e busca). Filtros específicos do projeto (campanha, página...) caem.
 */
@Service()
export class ProjectSwitch {
  private readonly router = inject(Router);
  private readonly store = inject(ProjectsStore);
  private readonly unsaved = inject(UnsavedChanges);

  async go(slug: string): Promise<void> {
    // Mesma rota com outro :slug não passa pelo guard de saída: pergunta aqui.
    if (!(await this.unsaved.confirmLeave())) return;
    const tree = this.router.parseUrl(this.router.url);
    const segments = tree.root.children['primary']?.segments.map((s) => s.path) ?? [];
    let path: string[];
    if (segments[0] === 'p' && segments.length >= 3) {
      path = ['p', slug, ...segments.slice(2)];
      const modules = resolveModules(this.store.bySlug(slug)?.funnel ?? { slug, modules: null });
      if (path[2] === 'doacoes' && path[3] === 'manuais' && !modules.manualRecords) path = path.slice(0, 3);
      if (path[2] === 'doacoes' && path[3] === 'app' && !modules.appAttribution) path = path.slice(0, 3);
    } else {
      path = ['p', slug, 'visao-geral'];
    }
    const kept: Params = {};
    let dropped = false;
    for (const [key, value] of Object.entries(tree.queryParams)) {
      if (PORTABLE_URL_KEYS.has(key)) kept[key] = value;
      else if (key !== 'lead' && key !== 'pg') dropped = true;
    }
    // A visão pode não existir no outro projeto (ex.: "Campanha" só com o módulo).
    if (kept[URL_KEYS.view]) {
      const split = resolveModules(this.store.bySlug(slug)?.funnel ?? { slug, modules: null }).recordViews === 'campaign_split';
      const v = String(kept[URL_KEYS.view]);
      const splitOnly = ['campanha', 'campanha-recorrente', 'automaticos'].includes(v);
      const standardOnly = ['pendentes', 'pix-direto', 'recorrentes'].includes(v);
      if ((splitOnly && !split) || (standardOnly && split)) delete kept[URL_KEYS.view];
    }
    await this.router
      .navigate(['/', ...path], { queryParams: kept })
      .then(() => {
        if (dropped) toast.info('Filtros específicos do projeto anterior foram limpos.');
      })
      .finally(() => this.unsaved.reset());
  }
}
