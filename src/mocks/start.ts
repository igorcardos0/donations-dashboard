import { type ApplicationRef, createComponent } from '@angular/core';
import { setupWorker } from 'msw/browser';
import type { RuntimeConfig } from '../app/core/config/runtime-config';
import type { MockHandle } from '../app/core/config/mock-bootstrap';
import { buildHandlers } from './handlers';
import { setApiBase } from './http';
import { startSimulator } from './simulator';

/**
 * Liga o backend simulado: MSW intercepta as chamadas a `apiBaseUrl` no próprio
 * navegador (aparecem na aba Rede do DevTools como requisições normais).
 */
export async function start(cfg: RuntimeConfig): Promise<MockHandle> {
  setApiBase(cfg.apiBaseUrl);
  const worker = setupWorker(...buildHandlers());
  await worker.start({
    serviceWorker: { url: '/mockServiceWorker.js' },
    onUnhandledRequest: 'bypass',
    quiet: true,
  });
  startSimulator();
  console.info('%c[mock] Backend simulado ativo — usuários demo com senha Demo@2026', 'color:#2a78d6');
  return {
    afterBootstrap(appRef: ApplicationRef) {
      void import('./devtools/dev-toolbar').then(({ DevToolbar }) => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const ref = createComponent(DevToolbar, { environmentInjector: appRef.injector, hostElement: host });
        appRef.attachView(ref.hostView);
      });
    },
  };
}
