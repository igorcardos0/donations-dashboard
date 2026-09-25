import type { ApplicationRef } from '@angular/core';
import type { RuntimeConfig } from './runtime-config';

export interface MockHandle {
  afterBootstrap(appRef: ApplicationRef): void;
}

export async function startMocks(_cfg: RuntimeConfig): Promise<MockHandle | null> {
  return null;
}
