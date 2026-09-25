import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { MOCK_BUILD, startMocks } from './app/core/config/mock-bootstrap';
import { loadRuntimeConfig, withMockFeatures } from './app/core/config/runtime-config';

registerLocaleData(localePt);

// 1) config.json → 2) Angular e, em paralelo, o backend simulado (só nos builds
// com mock). O inicializador do app espera o mock antes da primeira chamada à API.
loadRuntimeConfig()
  .then((cfg) => {
    const mock = startMocks(cfg);
    return Promise.all([bootstrapApplication(App, appConfig(MOCK_BUILD ? withMockFeatures(cfg) : cfg, MOCK_BUILD, mock)), mock]);
  })
  .then(([ref, mock]) => mock?.afterBootstrap(ref))
  .catch((err) => console.error(err));
