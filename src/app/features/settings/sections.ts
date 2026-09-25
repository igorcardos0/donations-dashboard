export interface SettingsSection {
  path: string;
  label: string;
  /** Subseção (recuada no menu). */
  sub?: boolean;
  /** Permissões extras para ver a seção (além de abrigos.view). */
  anyOf?: string[];
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { path: 'geral', label: 'Geral' },
  { path: 'contato', label: 'Contato e site' },
  { path: 'pagamentos', label: 'Pagamentos' },
  { path: 'rastreamento', label: 'Rastreamento e envios' },
  { path: 'rastreamento/dominios', label: 'Por domínio', sub: true },
  { path: 'rastreamento/paginas', label: 'Por página', sub: true },
  { path: 'modulos', label: 'Módulos' },
  { path: 'clarity', label: 'Clarity', anyOf: ['clarity.view'] },
  { path: 'avancado', label: 'Avançado' },
];
