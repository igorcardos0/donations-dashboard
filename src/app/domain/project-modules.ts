import type { Funnel, ProjectModules } from '@core/models';

/** Projeto que tinha as abas especiais no painel antigo (MANUAL_FUNNEL_SLUG). */
export const LEGACY_MODULES_SLUG = 'daniel';

export const DEFAULT_MODULES: ProjectModules = {
  manualRecords: false,
  appAttribution: false,
  recordViews: 'standard',
  manualPaymentConfirmation: false,
};

/**
 * Módulos do projeto. Enquanto o backend não envia `modules`
 * (docs/backend/03-modulos-por-projeto.md), o projeto "daniel" liga todos —
 * mesmo comportamento do painel antigo.
 */
export function resolveModules(funnel: Pick<Funnel, 'slug' | 'modules'> | null | undefined): ProjectModules {
  if (!funnel) return DEFAULT_MODULES;
  if (funnel.modules) return { ...DEFAULT_MODULES, ...funnel.modules };
  if (funnel.slug === LEGACY_MODULES_SLUG) {
    return {
      manualRecords: true,
      appAttribution: true,
      recordViews: 'campaign_split',
      manualPaymentConfirmation: true,
    };
  }
  return DEFAULT_MODULES;
}
