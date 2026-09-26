import { Service, inject } from '@angular/core';
import { ProjectsStore } from '../project/projects.store';
import { ProjectContext } from '../project/project-context';
import { SessionService } from './session.service';

/** Primeira tela útil: último projeto usado → Visão geral (ou Análise para quem só tem métricas). */
@Service()
export class Landing {
  private readonly session = inject(SessionService);
  private readonly store = inject(ProjectsStore);
  private readonly ctx = inject(ProjectContext);

  async path(): Promise<string> {
    await this.store.ensureLoaded();
    const items = this.store.sorted();
    const last = this.ctx.lastUsed();
    const project = items.find((p) => p.slug === last) ?? items.find((p) => p.isActive) ?? items[0];
    if (project) {
      if (this.session.can('registros.view')) return `/p/${project.slug}/visao-geral`;
      if (this.session.canAny(['metricas.view', 'clarity.view', 'alertas.view'])) return `/p/${project.slug}/analise`;
    }
    if (this.session.can('notas.view')) return '/notas';
    if (this.session.can('usuarios.view')) return '/equipe';
    return '/conta';
  }
}
