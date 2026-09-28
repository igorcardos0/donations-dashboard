import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  type ApplicationConfig,
  LOCALE_ID,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withRouterConfig,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { provideEchartsCore } from 'ngx-echarts';
import { routes } from './app.routes';
import { authInterceptor, baseUrlInterceptor, errorInterceptor, timeoutInterceptor } from './core/api/interceptors';
import { SessionService } from './core/auth/session.service';
import { MOCK_MODE, RUNTIME_CONFIG, type RuntimeConfig } from './core/config/runtime-config';
import { PageTitleStrategy } from './core/state/title-strategy';
import { ThemeService } from './core/theme/theme.service';

export function appConfig(cfg: RuntimeConfig, mockMode: boolean, backendReady: Promise<unknown> = Promise.resolve()): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      { provide: RUNTIME_CONFIG, useValue: cfg },
      { provide: MOCK_MODE, useValue: mockMode },
      { provide: LOCALE_ID, useValue: 'pt-BR' },
      provideRouter(
        routes,
        withComponentInputBinding(),
        withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
        withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      ),
      { provide: TitleStrategy, useClass: PageTitleStrategy },
      provideHttpClient(
        withFetch(),
        withInterceptors([errorInterceptor, timeoutInterceptor, baseUrlInterceptor, authInterceptor]),
      ),
      provideSpartanHlm(),
      // App instalável (PWA). Só no build de produção: no demo o service worker do mock (MSW) ocupa o mesmo escopo.
      provideServiceWorker('ngsw-worker.js', {
        enabled: !isDevMode() && !mockMode,
        registrationStrategy: 'registerWhenStable:30000',
      }),
      provideEchartsCore({ echarts: () => import('./shared/chart/echarts-setup').then((m) => m.default) }),
      provideAppInitializer(() => {
        inject(ThemeService);
        const session = inject(SessionService);
        // No demo, o service worker do mock precisa estar ativo antes de /users/me.
        return backendReady.then(() => session.init());
      }),
    ],
  };
}
