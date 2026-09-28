import { inject } from '@angular/core';
import { type ActivatedRouteSnapshot, type CanActivateFn, type CanDeactivateFn, Router, type RouterStateSnapshot } from '@angular/router';
import { toast } from '@spartan-ng/brain/sonner';
import { type HasUnsavedChanges, UnsavedChanges } from '../state/unsaved-changes';
import { ProjectsStore } from '../project/projects.store';
import { ProjectContext } from '../project/project-context';
import { SessionService } from './session.service';
import { Landing } from './landing';

/** Área logada. */
export const authGuard: CanActivateFn = (_route, state: RouterStateSnapshot) => {
  const session = inject(SessionService);
  if (session.status() === 'authenticated') return true;
  return inject(Router).createUrlTree(['/entrar'], { queryParams: state.url && state.url !== '/' ? { redirect: state.url } : {} });
};

/** /entrar só para quem não está logado. */
export const guestGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  return session.status() === 'authenticated' ? inject(Router).createUrlTree(['/']) : true;
};

/**
 * /p/:slug/analise → primeira aba permitida, com os filtros da URL. É guard (e não
 * redirectTo) para rodar depois do authGuard: antes do login ainda não há permissões.
 */
export const analysisLandingGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const slug = route.pathFromRoot.map((r) => r.paramMap.get('slug')).find(Boolean) ?? '';
  const session = inject(SessionService);
  const tab = session.can('metricas.view') ? 'conversao' : 'comportamento';
  return inject(Router).createUrlTree(['/p', slug, 'analise', tab], { queryParams: route.queryParams, fragment: route.fragment ?? undefined });
};

/**
 * Lançamentos saiu de Análise e foi para Alertas. Os avisos antigos do Telegram
 * apontam para /p/:slug/analise/lancamentos?id=: continuam abrindo o lançamento.
 */
export const launchesMovedGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const slug = route.pathFromRoot.map((r) => r.paramMap.get('slug')).find(Boolean) ?? null;
  return inject(Router).createUrlTree(['/alertas', 'lancamentos'], { queryParams: { ...route.queryParams, projeto: slug } });
};

/** data: { anyOf: ['pixels.view', ...] } */
export const permissionGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const keys = (route.data['anyOf'] as string[] | undefined) ?? [];
  if (!keys.length || inject(SessionService).canAny(keys)) return true;
  return inject(Router).createUrlTree(['/sem-acesso']);
};

/** /p/:slug — o projeto precisa existir na lista do usuário. */
export const projectGuard: CanActivateFn = async (route: ActivatedRouteSnapshot) => {
  const store = inject(ProjectsStore);
  const router = inject(Router);
  const ctx = inject(ProjectContext);
  const landing = inject(Landing);
  await store.ensureLoaded();
  const slug = route.paramMap.get('slug');
  if (slug && store.bySlug(slug)) {
    ctx.set(slug);
    return true;
  }
  toast.error('Projeto não encontrado ou sem acesso.');
  return router.parseUrl(await landing.path());
};

/** "/" → primeira tela útil para o usuário. */
export const landingGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const landing = inject(Landing);
  return router.parseUrl(await landing.path());
};

export type { HasUnsavedChanges } from '../state/unsaved-changes';

export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => inject(UnsavedChanges).confirmFor(component ?? null);
