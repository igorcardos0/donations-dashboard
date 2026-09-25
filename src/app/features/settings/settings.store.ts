import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { toast } from '@spartan-ng/brain/sonner';
import { firstValueFrom } from 'rxjs';
import type { Funnel, PixelRoute, UpdateFunnelPayload, UtmifyToken } from '@core/models';
import { FunnelsApi } from '@core/api-services/funnels.api';
import { IntegrationsApi } from '@core/api-services/integrations.api';
import { type ApiError, toApiError } from '@core/api/api-error';
import { SessionService } from '@core/auth/session.service';
import { ProjectContext } from '@core/project/project-context';
import { ProjectsStore } from '@core/project/projects.store';

/**
 * Estado das Configurações do projeto atual: o projeto completo (GET /funnels/:slug),
 * as listas dos seletores (tokens Utmify e grupos de pixels) e o salvar por seção.
 * Provido pela página: cada visita começa do servidor.
 */
@Injectable()
export class SettingsStore {
  private readonly funnels = inject(FunnelsApi);
  private readonly integrations = inject(IntegrationsApi);
  private readonly projects = inject(ProjectsStore);
  private readonly session = inject(SessionService);
  readonly ctx = inject(ProjectContext);

  readonly funnel = signal<Funnel | null>(null);
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly error = signal<ApiError | null>(null);

  readonly tokens = signal<UtmifyToken[]>([]);
  readonly pixelRoutes = signal<PixelRoute[]>([]);
  /** Grupos de pixels existentes (valor de `funnel` nas rotas). */
  readonly pixelGroups = computed(() => [...new Set(this.pixelRoutes().map((r) => r.funnel))].sort());

  readonly canEdit = computed(() => this.session.can('abrigos.edit'));
  readonly canDelete = computed(() => this.session.can('abrigos.delete'));

  constructor() {
    effect(() => {
      const slug = this.ctx.slug();
      if (slug) untracked(() => void this.load(slug));
    });
    void this.loadOptions();
  }

  async load(slug = this.ctx.slug()): Promise<void> {
    if (!slug) return;
    this.status.set('loading');
    this.error.set(null);
    try {
      const funnel = await firstValueFrom(this.funnels.get(slug));
      if (this.ctx.slug() !== slug) return;
      this.funnel.set(funnel);
      this.status.set('ready');
    } catch (err) {
      this.error.set(toApiError(err));
      this.status.set('error');
    }
  }

  /** Tokens e pixels: falha aqui não bloqueia a tela (os seletores ficam só com o valor atual). */
  private async loadOptions(): Promise<void> {
    const [tokens, routes] = await Promise.allSettled([
      firstValueFrom(this.integrations.utmifyTokens()),
      firstValueFrom(this.integrations.pixelRoutes()),
    ]);
    if (tokens.status === 'fulfilled') this.tokens.set(tokens.value);
    if (routes.status === 'fulfilled') this.pixelRoutes.set(routes.value);
  }

  /** PATCH só com o que mudou. Devolve false se falhar (o formulário continua sujo). */
  async save(patch: UpdateFunnelPayload, message = 'Alterações salvas'): Promise<boolean> {
    const funnel = this.funnel();
    if (!funnel) return false;
    if (!Object.keys(patch).length) return true;
    try {
      const updated = await firstValueFrom(this.funnels.update(funnel.id, patch));
      this.funnel.set(updated);
      this.projects.upsert(updated);
      toast.success(message);
      return true;
    } catch (err) {
      toast.error(toApiError(err).message);
      return false;
    }
  }
}
