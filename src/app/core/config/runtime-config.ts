import { InjectionToken } from '@angular/core';

/**
 * Configuração lida em runtime de `public/config.json` — permite apontar o mesmo
 * build para outro backend sem recompilar. Ver docs/backend/02-ligacao-ao-backend.md.
 */
export interface RuntimeConfig {
  /** Base da API. '/api' usa o mesmo host (proxy do dev server ou reverse proxy). */
  apiBaseUrl: string;
  /** Base pública exibida nas URLs de webhook (substitui BACKEND_PUBLIC_BASE_URL). */
  webhookPublicBaseUrl: string;
  /** 'bearer' (v1) ou 'cookie' (endurecimento opcional). */
  authMode: 'bearer' | 'cookie';
  /** Intervalo do tempo real, em ms. */
  realtimeMs: number;
  features: {
    /** POST /records/stats disponível (gráfico de tendência e top campanhas). */
    stats: boolean;
    /** orderBy/orderDir aceitos em /records/query. */
    recordSort: boolean;
  };
}

export const DEFAULT_RUNTIME_CONFIG: RuntimeConfig = {
  apiBaseUrl: '/api',
  webhookPublicBaseUrl: 'https://api.example.org',
  authMode: 'bearer',
  realtimeMs: 8000,
  features: { stats: true, recordSort: true },
};

export const RUNTIME_CONFIG = new InjectionToken<RuntimeConfig>('RUNTIME_CONFIG');

/** true quando o backend simulado (MSW) está ativo neste build. */
export const MOCK_MODE = new InjectionToken<boolean>('MOCK_MODE', { factory: () => false });

export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const res = await fetch('config.json', { cache: 'no-store' });
    if (!res.ok) return DEFAULT_RUNTIME_CONFIG;
    const json = (await res.json()) as Partial<RuntimeConfig>;
    return {
      ...DEFAULT_RUNTIME_CONFIG,
      ...json,
      features: { ...DEFAULT_RUNTIME_CONFIG.features, ...(json.features ?? {}) },
    };
  } catch {
    return DEFAULT_RUNTIME_CONFIG;
  }
}
