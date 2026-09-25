import type { Route, Routes } from '@angular/router';
import { authGuard, guestGuard, landingGuard, permissionGuard, projectGuard } from './core/auth/guards';

const RECORDS = ['abrigos.view', 'registros.view'];

/** Tela ainda não construída nesta fase — mostra o que virá (plano, fases F4–F6). */
function soon(path: string, title: string, phase: string, bullets: string[], anyOf: string[] = []): Route {
  return {
    path,
    canActivate: anyOf.length ? [permissionGuard] : [],
    loadComponent: () => import('./features/system/coming-soon.page').then((m) => m.ComingSoonPage),
    data: { anyOf, soon: { title, phase, bullets } },
    title,
  };
}

export const routes: Routes = [
  {
    path: 'entrar',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
    title: 'Entrar',
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/app-shell').then((m) => m.AppShell),
    children: [
      { path: '', pathMatch: 'full', canActivate: [landingGuard], children: [] },
      {
        path: 'p/:slug',
        canActivate: [projectGuard],
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'visao-geral' },
          {
            path: 'visao-geral',
            canActivate: [permissionGuard],
            data: { anyOf: RECORDS },
            loadComponent: () => import('./features/overview/overview.page').then((m) => m.OverviewPage),
            title: 'Visão geral',
          },
          {
            path: 'doacoes',
            canActivate: [permissionGuard],
            data: { anyOf: RECORDS },
            loadComponent: () => import('./features/records/records.page').then((m) => m.RecordsPage),
            title: 'Doações',
          },
          soon(
            'doacoes/manuais',
            'Registros manuais',
            'F6',
            [
              'Tabela com as colunas definidas pelo projeto (texto, número, Sim/Não, CNPJ, WhatsApp).',
              'Inserir registro em diálogo com máscaras; exclusão em lote; totais dos campos numéricos no período.',
              '"Gerenciar campos" para quem tem a permissão manual.fields.',
            ],
            ['manual.view'],
          ),
          soon(
            'doacoes/app',
            'Atribuição do app',
            'F6',
            ['Redirect → doação por plataforma, com status "Doou", "Doou (baixa confiança)" e "Pendente", e filtros.'],
            ['app.view'],
          ),
          soon(
            'analise',
            'Análise de conversão',
            'F6',
            [
              'Conversão por navegador, sistema, dispositivo e app de origem.',
              '"Oportunidades": segmentos que convertem abaixo do esperado, com confiança estatística e valor recuperável.',
              'Filtros de período e campanha; "Recalcular" ignora o cache de 5 min.',
            ],
            ['metricas.view'],
          ),
          soon(
            'configuracoes',
            'Configurações do projeto',
            'F4',
            [
              'Seções: Geral, Contato e site (com termômetro), Pagamentos, Rastreamento e envios, Módulos, Avançado.',
              'Herança visível: campo vazio mostra o valor efetivo com o selo "herdado de Projeto/Cenário".',
              'Configuração por página e por domínio, com prévia do que será apagado ao salvar.',
            ],
            ['abrigos.view'],
          ),
        ],
      },
      {
        path: 'projetos',
        canActivate: [permissionGuard],
        data: { anyOf: ['abrigos.view'] },
        loadComponent: () => import('./features/projects/projects.page').then((m) => m.ProjectsPage),
        title: 'Projetos',
      },
      soon(
        'projetos/novo',
        'Novo projeto',
        'F4',
        ['Assistente em 4 passos: Básico → Pagamento → Rastreamento → Revisão.', 'Ao concluir, abre Pagamentos com o checklist das URLs de webhook.'],
        ['abrigos.create'],
      ),
      { path: 'integracoes', pathMatch: 'full', redirectTo: 'integracoes/utmify' },
      soon('integracoes/utmify', 'Tokens Utmify', 'F5', ['Biblioteca de tokens com "Usado por" e troca de token em diálogo.'], ['tokens.view']),
      soon(
        'integracoes/pixels',
        'Pixels Meta',
        'F5',
        ['Grupos de pixels com condições por palavra-chave.', 'Simulador: digite um utm_campaign e veja qual pixel recebe o evento.'],
        ['pixels.view'],
      ),
      soon('equipe', 'Equipe', 'F5', ['Usuários, matriz de permissões por grupo e acesso por projeto.'], ['usuarios.view']),
      soon(
        'notas',
        'Notas da equipe',
        'F5',
        ['Procedimentos e lembretes operacionais (antes "Lembretes", liberado por um e-mail fixo no código).'],
        ['notas.view'],
      ),
      soon('conta', 'Minha conta', 'F5', ['Perfil, troca de senha com gerador e medidor, preferência de tema e expiração da sessão.']),
      {
        path: 'sem-acesso',
        loadComponent: () => import('./features/system/no-access.page').then((m) => m.NoAccessPage),
        title: 'Sem acesso',
      },
      {
        path: '**',
        loadComponent: () => import('./features/system/not-found.page').then((m) => m.NotFoundPage),
        title: 'Página não encontrada',
      },
    ],
  },
];
