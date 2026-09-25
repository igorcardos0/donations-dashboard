/**
 * Rótulos das permissões — os mesmos do catálogo do backend (auth/permissions.ts:
 * PERMISSION_LABELS, ACTION_LABELS, GROUP_LABELS). O catálogo oficial vem de
 * GET /users/permissions-catalog; isto serve para exibir chaves fora dele.
 */
const GROUP_LABELS: Record<string, string> = {
  abrigos: 'Projetos',
  registros: 'Doações',
  manual: 'Registros manuais',
  app: 'Atribuição do app',
  pixels: 'Pixels Meta',
  tokens: 'Tokens Utmify',
  metricas: 'Análise',
  usuarios: 'Equipe',
  notas: 'Notas',
  api: 'API pública',
};

const ACTION_LABELS: Record<string, string> = {
  view: 'Ver',
  create: 'Criar',
  edit: 'Editar',
  delete: 'Excluir',
  secret: 'Revelar segredo',
  password: 'Redefinir senha de outros',
  fields: 'Gerenciar campos',
  campanhas: 'Receita por campanha',
};

export function groupLabel(group: string): string {
  return GROUP_LABELS[group] ?? group.charAt(0).toUpperCase() + group.slice(1);
}

/** "pixels.edit" → "Pixels Meta · Editar". */
export function permissionLabel(key: string): string {
  const [group, action = ''] = key.split('.');
  return `${groupLabel(group)} · ${ACTION_LABELS[action] ?? action}`;
}

/** Marcar o grupo inteiro: todas as chaves do grupo entram (ou saem). */
export function toggleGroup(selected: readonly string[], groupKeys: readonly string[], on: boolean): string[] {
  const set = new Set(selected);
  for (const k of groupKeys) {
    if (on) set.add(k);
    else set.delete(k);
  }
  return [...set];
}

export type GroupState = 'all' | 'some' | 'none';

export function groupState(selected: readonly string[], groupKeys: readonly string[]): GroupState {
  const n = groupKeys.filter((k) => selected.includes(k)).length;
  return n === 0 ? 'none' : n === groupKeys.length ? 'all' : 'some';
}
