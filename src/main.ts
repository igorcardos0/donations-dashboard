import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { startMocks } from './app/core/config/mock-bootstrap';
import { loadRuntimeConfig } from './app/core/config/runtime-config';

registerLocaleData(localePt);

// 1) config.json → 2) backend simulado (só nos builds com mock) → 3) Angular.
loadRuntimeConfig()
  .then((cfg) => startMocks(cfg).then((mock) => ({ cfg, mock })))
  .then(({ cfg, mock }) =>
    bootstrapApplication(App, appConfig(cfg, mock !== null)).then((ref) => mock?.afterBootstrap(ref)),
  )
  .catch((err) => console.error(err));
