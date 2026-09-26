import type { ProjectModules } from '@core/models';
import type { RuntimeConfig } from '@core/config/runtime-config';

export interface NavItem {
  label: string;
  icon: string;
  /** Caminho relativo ao projeto ('visao-geral') ou absoluto ('/projetos'). */
  path: string;
  anyOf: string[];
  children?: NavItem[];
  exact?: boolean;
  /**
   * Só aparece com esta opção ligada no `config.json`. Sem isso, admin (que tem
   * todas as permissões) veria um item que só leva a "ainda não está no servidor".
   */
  feature?: keyof RuntimeConfig['features'];
}

export function projectNav(modules: ProjectModules): NavItem[] {
  const donations: NavItem = {
    label: 'Doações',
    icon: 'lucideHandCoins',
    path: 'doacoes',
    anyOf: ['registros.view'],
    exact: true,
    children: [
      ...(modules.manualRecords ? [{ label: 'Registros manuais', icon: 'lucideFileText', path: 'doacoes/manuais', anyOf: ['manual.view'] }] : []),
      ...(modules.appAttribution ? [{ label: 'Atribuição do app', icon: 'lucideSmartphone', path: 'doacoes/app', anyOf: ['app.view'] }] : []),
    ],
  };
  return [
    { label: 'Visão geral', icon: 'lucideLayoutDashboard', path: 'visao-geral', anyOf: ['registros.view'] },
    donations,
    { label: 'Análise', icon: 'lucideChartLine', path: 'analise', anyOf: ['metricas.view', 'clarity.view', 'alertas.view'] },
    { label: 'Configurações', icon: 'lucideSettings', path: 'configuracoes', anyOf: ['abrigos.view'] },
  ];
}

export const ORG_NAV: NavItem[] = [
  { label: 'Alertas', icon: 'lucideBell', path: '/alertas', anyOf: ['alertas.view'], feature: 'sentinel' },
  { label: 'Projetos', icon: 'lucideFolderKanban', path: '/projetos', anyOf: ['abrigos.view'] },
  {
    label: 'Integrações',
    icon: 'lucidePlug',
    path: '/integracoes',
    anyOf: ['tokens.view', 'pixels.view'],
    children: [
      { label: 'Tokens Utmify', icon: 'lucideKeyRound', path: '/integracoes/utmify', anyOf: ['tokens.view'] },
      { label: 'Pixels Meta', icon: 'lucideTarget', path: '/integracoes/pixels', anyOf: ['pixels.view'] },
    ],
  },
  { label: 'Equipe', icon: 'lucideUsers', path: '/equipe', anyOf: ['usuarios.view'] },
  { label: 'Notas', icon: 'lucideStickyNote', path: '/notas', anyOf: ['notas.view'] },
];
