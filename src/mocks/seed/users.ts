import type { PermissionGroup } from '@core/models';

/** Usuários demo (senha de todos: Demo@2026). Senha em texto puro — é mock. */
export interface MockUser {
  id: number;
  email: string;
  name: string | null;
  password: string;
  isAdmin: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  permissions: string[];
  funnelIds: number[];
}

export const DEMO_PASSWORD = 'Demo@2026';

export const SEED_USERS: MockUser[] = [
  {
    id: 1,
    email: 'admin@demo.local',
    name: 'Ana Administradora',
    password: DEMO_PASSWORD,
    isAdmin: true,
    isActive: true,
    lastLoginAt: '2026-09-22T21:14:00.000Z',
    createdAt: '2026-01-05T12:00:00.000Z',
    updatedAt: '2026-09-22T21:14:00.000Z',
    permissions: [],
    funnelIds: [],
  },
  {
    id: 2,
    email: 'operador@demo.local',
    name: 'Otávio Operador',
    password: DEMO_PASSWORD,
    isAdmin: false,
    isActive: true,
    lastLoginAt: '2026-09-21T13:02:00.000Z',
    createdAt: '2026-03-01T12:00:00.000Z',
    updatedAt: '2026-09-21T13:02:00.000Z',
    permissions: ['abrigos.view', 'registros.view', 'registros.edit', 'manual.view', 'manual.create', 'manual.delete', 'app.view'],
    funnelIds: [1, 3],
  },
  {
    id: 3,
    email: 'analista@demo.local',
    name: 'Alice Analista',
    password: DEMO_PASSWORD,
    isAdmin: false,
    isActive: true,
    lastLoginAt: '2026-09-18T10:40:00.000Z',
    createdAt: '2026-04-12T12:00:00.000Z',
    updatedAt: '2026-09-18T10:40:00.000Z',
    permissions: ['metricas.view', 'clarity.view'],
    funnelIds: [2],
  },
  {
    id: 4,
    email: 'notas@demo.local',
    name: 'Nina Notas',
    password: DEMO_PASSWORD,
    isAdmin: false,
    isActive: true,
    lastLoginAt: null,
    createdAt: '2026-06-30T12:00:00.000Z',
    updatedAt: '2026-06-30T12:00:00.000Z',
    permissions: ['notas.view', 'notas.edit'],
    funnelIds: [1],
  },
];

export const PERMISSIONS_CATALOG: PermissionGroup[] = [
  {
    key: 'abrigos',
    label: 'Projetos',
    permissions: [
      { key: 'abrigos.view', label: 'Ver projetos' },
      { key: 'abrigos.create', label: 'Criar projetos' },
      { key: 'abrigos.edit', label: 'Editar projetos' },
      { key: 'abrigos.delete', label: 'Excluir projetos' },
      { key: 'abrigos.secret', label: 'Revelar segredo do webhook' },
    ],
  },
  {
    key: 'registros',
    label: 'Doações',
    permissions: [
      { key: 'registros.view', label: 'Ver doações' },
      { key: 'registros.edit', label: 'Marcar pago, editar e enviar' },
      { key: 'registros.delete', label: 'Excluir doações' },
    ],
  },
  {
    key: 'metricas',
    label: 'Análise',
    permissions: [
      { key: 'metricas.view', label: 'Ver análise de conversão' },
      { key: 'metricas.campanhas', label: 'Receita por campanha (API da régua de ROI)' },
    ],
  },
  {
    key: 'clarity',
    label: 'Comportamento (Clarity)',
    permissions: [
      { key: 'clarity.view', label: 'Ver métricas do Clarity' },
      { key: 'clarity.edit', label: 'Cadastrar/editar projeto e token do Clarity' },
      { key: 'clarity.sync', label: 'Coletar do Clarity agora (gasta cota diária)' },
    ],
  },
  {
    key: 'alertas',
    label: 'Alertas (Sentinela)',
    permissions: [
      { key: 'alertas.view', label: 'Ver alertas e lançamentos em observação' },
      { key: 'alertas.edit', label: 'Reconhecer/silenciar alertas e monitorar lançamentos' },
    ],
  },
  { key: 'api', label: 'API pública', permissions: [{ key: 'api.view', label: 'Dados agregados sem dados pessoais (token externo)' }] },
  {
    key: 'pixels',
    label: 'Pixels Meta',
    permissions: [
      { key: 'pixels.view', label: 'Ver pixels' },
      { key: 'pixels.create', label: 'Criar pixels' },
      { key: 'pixels.edit', label: 'Editar pixels' },
      { key: 'pixels.delete', label: 'Excluir pixels' },
    ],
  },
  {
    key: 'tokens',
    label: 'Tokens Utmify',
    permissions: [
      { key: 'tokens.view', label: 'Ver tokens' },
      { key: 'tokens.create', label: 'Criar tokens' },
      { key: 'tokens.edit', label: 'Editar tokens' },
      { key: 'tokens.delete', label: 'Excluir tokens' },
    ],
  },
  {
    key: 'usuarios',
    label: 'Equipe',
    permissions: [
      { key: 'usuarios.view', label: 'Ver usuários' },
      { key: 'usuarios.create', label: 'Criar usuários' },
      { key: 'usuarios.edit', label: 'Editar usuários' },
      { key: 'usuarios.delete', label: 'Excluir usuários' },
      { key: 'usuarios.password', label: 'Redefinir senhas' },
    ],
  },
  {
    key: 'manual',
    label: 'Registros manuais',
    permissions: [
      { key: 'manual.view', label: 'Ver registros manuais' },
      { key: 'manual.create', label: 'Inserir registros' },
      { key: 'manual.delete', label: 'Excluir registros' },
      { key: 'manual.fields', label: 'Gerenciar campos' },
    ],
  },
  {
    key: 'app',
    label: 'Atribuição do app',
    permissions: [
      { key: 'app.view', label: 'Ver atribuição do app' },
      { key: 'app.delete', label: 'Excluir registros do app' },
    ],
  },
  {
    key: 'notas',
    label: 'Notas',
    permissions: [
      { key: 'notas.view', label: 'Ver notas' },
      { key: 'notas.edit', label: 'Editar notas' },
    ],
  },
];
