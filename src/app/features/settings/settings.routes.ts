import type { Routes } from '@angular/router';
import { permissionGuard, unsavedChangesGuard } from '@core/auth/guards';

const leave = [unsavedChangesGuard];

export default [
  { path: '', pathMatch: 'full', redirectTo: 'geral' },
  {
    path: 'geral',
    title: 'Configurações · Geral',
    canDeactivate: leave,
    loadComponent: () => import('./general.section').then((m) => m.GeneralSection),
  },
  {
    path: 'contato',
    title: 'Configurações · Contato e site',
    canDeactivate: leave,
    loadComponent: () => import('./contact.section').then((m) => m.ContactSection),
  },
  {
    path: 'pagamentos',
    title: 'Configurações · Pagamentos',
    canDeactivate: leave,
    loadComponent: () => import('./payments.section').then((m) => m.PaymentsSection),
  },
  {
    path: 'rastreamento',
    title: 'Configurações · Rastreamento e envios',
    canDeactivate: leave,
    loadComponent: () => import('./tracking.section').then((m) => m.TrackingSection),
  },
  {
    path: 'rastreamento/dominios',
    title: 'Configurações · Envios por domínio',
    canDeactivate: leave,
    loadComponent: () => import('./domains.section').then((m) => m.DomainsSection),
  },
  {
    path: 'rastreamento/paginas',
    title: 'Configurações · Envios por página',
    canDeactivate: leave,
    loadComponent: () => import('./pages.section').then((m) => m.PagesSection),
  },
  {
    path: 'modulos',
    title: 'Configurações · Módulos',
    canDeactivate: leave,
    loadComponent: () => import('./modules.section').then((m) => m.ModulesSection),
  },
  {
    path: 'clarity',
    title: 'Configurações · Clarity',
    canActivate: [permissionGuard],
    canDeactivate: leave,
    data: { anyOf: ['clarity.view'] },
    loadComponent: () => import('./clarity.section').then((m) => m.ClaritySection),
  },
  {
    path: 'avancado',
    title: 'Configurações · Avançado',
    loadComponent: () => import('./advanced.section').then((m) => m.AdvancedSection),
  },
] satisfies Routes;
