/** Usuários e permissões — portado de webhooks-next-front/src/lib/{users,permissions}.ts. */

export type PanelUser = {
  id: number;
  email: string;
  name: string | null;
  isAdmin: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  permissions: string[];
  funnelIds: number[];
};

export type CurrentUser = {
  id: number;
  email: string;
  name: string | null;
  isAdmin: boolean;
  permissions: string[];
};

export type CreateUserPayload = {
  email: string;
  name: string | null;
  password: string;
  isAdmin: boolean;
  isActive: boolean;
};

export type UpdateUserPayload = {
  email?: string;
  name?: string | null;
  isAdmin?: boolean;
  isActive?: boolean;
};

export type PermissionItem = { key: string; label: string };

export type PermissionGroup = {
  key: string;
  label: string;
  permissions: PermissionItem[];
};

/** Chaves de permissão conhecidas pelo front (o catálogo vem do backend). */
export type PermissionKey =
  | 'abrigos.view'
  | 'abrigos.create'
  | 'abrigos.edit'
  | 'abrigos.delete'
  | 'abrigos.secret'
  | 'metricas.view'
  | 'metricas.campanhas'
  | 'clarity.view'
  | 'clarity.edit'
  | 'clarity.sync'
  | 'alertas.view'
  | 'alertas.edit'
  | 'pixels.view'
  | 'pixels.create'
  | 'pixels.edit'
  | 'pixels.delete'
  | 'tokens.view'
  | 'tokens.create'
  | 'tokens.edit'
  | 'tokens.delete'
  | 'usuarios.view'
  | 'usuarios.create'
  | 'usuarios.edit'
  | 'usuarios.delete'
  | 'usuarios.password'
  | 'registros.view'
  | 'registros.edit'
  | 'registros.delete'
  | 'manual.view'
  | 'manual.create'
  | 'manual.delete'
  | 'manual.fields'
  | 'app.view'
  | 'app.delete'
  | 'api.view'
  // [novo] substitui o e-mail fixo de "Lembretes" — ver docs/backend/05-permissoes-e-escopo.md
  | 'notas.view'
  | 'notas.edit';
