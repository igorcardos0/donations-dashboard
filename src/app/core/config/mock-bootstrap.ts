import type { ApplicationRef } from '@angular/core';
import type { RuntimeConfig } from './runtime-config';

/**
 * Liga o backend simulado (MSW). Nas configurações `real` e `production` do
 * angular.json este arquivo é trocado por mock-bootstrap.noop.ts, então msw e
 * faker nem entram no bundle.
 */
export interface MockHandle {
  afterBootstrap(appRef: ApplicationRef): void;
}

export async function startMocks(cfg: RuntimeConfig): Promise<MockHandle | null> {
  const { start } = await import('../../../mocks/start');
  return start(cfg);
}
