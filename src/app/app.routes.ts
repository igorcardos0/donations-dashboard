import type { Routes } from '@angular/router';
import { analysisLandingGuard, authGuard, guestGuard, landingGuard, launchesMovedGuard, permissionGuard, projectGuard, unsavedChangesGuard } from './core/auth/guards';

/** O backend exige registros.view em /records/* (não basta abrigos.view). */
const RECORDS = ['registros.view'];
/** Conversão (metricas.view) ou Comportamento/Clarity (clarity.view). Lançamentos foi para Alertas. */
const ANALYSIS = ['metricas.view', 'clarity.view'];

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
          {
            path: 'doacoes/manuais',
            canActivate: [permissionGuard],
            data: { anyOf: ['manual.view'] },
            loadComponent: () => import('./features/manual/manual.page').then((m) => m.ManualPage),
            title: 'Registros manuais',
          },
          {
            path: 'doacoes/app',
            canActivate: [permissionGuard],
            data: { anyOf: ['app.view'] },
            loadComponent: () => import('./features/app-attribution/app-attribution.page').then((m) => m.AppAttributionPage),
            title: 'Atribuição do app',
          },
          // Endereço antigo (links dos avisos no Telegram): Lançamentos agora fica em Alertas.
          { path: 'analise/lancamentos', canActivate: [launchesMovedGuard], children: [] },
          {
            path: 'analise',
            canActivate: [permissionGuard],
            data: { anyOf: ANALYSIS },
            loadComponent: () => import('./features/analysis/analysis.shell').then((m) => m.AnalysisShell),
            children: [
              // Links antigos (/analise?p=...) continuam abrindo a Conversão, com os filtros.
              { path: '', pathMatch: 'full', canActivate: [analysisLandingGuard], children: [] },
              {
                path: 'conversao',
                canActivate: [permissionGuard],
                data: { anyOf: ['metricas.view'] },
                loadComponent: () => import('./features/analysis/analysis.page').then((m) => m.AnalysisPage),
                title: 'Análise · Conversão',
              },
              {
                path: 'comportamento',
                canActivate: [permissionGuard],
                data: { anyOf: ['clarity.view'] },
                loadComponent: () => import('./features/analysis/behavior.page').then((m) => m.BehaviorPage),
                title: 'Análise · Comportamento',
              },
            ],
          },
          {
            path: 'configuracoes',
            canActivate: [permissionGuard],
            data: { anyOf: ['abrigos.view'] },
            loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
            loadChildren: () => import('./features/settings/settings.routes'),
            title: 'Configurações',
          },
        ],
      },
      {
        path: 'alertas',
        canActivate: [permissionGuard],
        data: { anyOf: ['alertas.view'] },
        loadComponent: () => import('./features/alerts/alerts.shell').then((m) => m.AlertsShell),
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/alerts/alerts.page').then((m) => m.AlertsPage), title: 'Central de alertas' },
          { path: 'lancamentos', loadComponent: () => import('./features/alerts/launches.page').then((m) => m.LaunchesPage), title: 'Alertas · Lançamentos' },
          {
            path: 'vigiar',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () => import('./features/alerts/watch.page').then((m) => m.WatchPage),
            title: 'Alertas · O que vigiar',
          },
        ],
      },
      {
        path: 'projetos',
        canActivate: [permissionGuard],
        data: { anyOf: ['abrigos.view'] },
        loadComponent: () => import('./features/projects/projects.page').then((m) => m.ProjectsPage),
        title: 'Projetos',
      },
      {
        path: 'projetos/novo',
        canActivate: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        data: { anyOf: ['abrigos.create'] },
        loadComponent: () => import('./features/projects/new-project.page').then((m) => m.NewProjectPage),
        title: 'Novo projeto',
      },
      { path: 'integracoes', pathMatch: 'full', redirectTo: 'integracoes/utmify' },
      {
        path: 'integracoes/utmify',
        canActivate: [permissionGuard],
        data: { anyOf: ['tokens.view'] },
        loadComponent: () => import('./features/integrations/tokens.page').then((m) => m.TokensPage),
        title: 'Tokens Utmify',
      },
      {
        path: 'integracoes/pixels',
        canActivate: [permissionGuard],
        data: { anyOf: ['pixels.view'] },
        loadComponent: () => import('./features/integrations/pixels.page').then((m) => m.PixelsPage),
        title: 'Pixels Meta',
      },
      {
        path: 'equipe',
        canActivate: [permissionGuard],
        data: { anyOf: ['usuarios.view'] },
        loadComponent: () => import('./features/team/team.page').then((m) => m.TeamPage),
        title: 'Equipe',
      },
      {
        path: 'notas',
        canActivate: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        data: { anyOf: ['notas.view'] },
        loadComponent: () => import('./features/notes/notes.page').then((m) => m.NotesPage),
        title: 'Notas',
      },
      {
        path: 'conta',
        loadComponent: () => import('./features/account/account.page').then((m) => m.AccountPage),
        title: 'Minha conta',
      },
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
