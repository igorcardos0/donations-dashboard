import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HlmToaster } from '@spartan-ng/helm/sonner';
import { AppUpdates } from './core/pwa/app-updates';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HlmToaster],
  template: `
    <router-outlet />
    <hlm-toaster position="bottom-right" [richColors]="true" [closeButton]="true" />
  `,
})
export class App {
  constructor() {
    inject(AppUpdates).start();
  }
}
