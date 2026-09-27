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
    /** Campo `modules` no projeto (docs/backend/03). Sem ele, a seção Módulos fica só leitura. */
    modules: boolean;
    /** GET /funnels/:slug/records/:leadId (doc 06 §2). Sem ele, a gaveta busca por texto. */
    recordById: boolean;
    /** GET /utmify-tokens/:id/usage (doc 07 §3). Sem ele, "Usado por" é calculado no navegador. */
    tokenUsage: boolean;
    /** Rotas /sentinel/* (docs/futuro/03): aba Lançamentos na Análise. */
    sentinel: boolean;
    /** POST /records/checkouts: "Checkouts que mais convertem" na Visão geral. */
    checkoutInsights: boolean;
  };
}

export const DEFAULT_RUNTIME_CONFIG: RuntimeConfig = {
  apiBaseUrl: '/api',
  webhookPublicBaseUrl: 'https://api.example.org',
  authMode: 'bearer',
  realtimeMs: 8000,
  // Padrão = o que o backend real já tem hoje. O mock liga tudo (withMockFeatures).
  features: { stats: false, recordSort: false, modules: false, recordById: false, tokenUsage: false, sentinel: false, checkoutInsights: false },
};

/** O backend simulado implementa tudo o que ainda está pendente no real. */
export function withMockFeatures(cfg: RuntimeConfig): RuntimeConfig {
  return { ...cfg, features: { stats: true, recordSort: true, modules: true, recordById: true, tokenUsage: true, sentinel: true, checkoutInsights: true } };
}

export const RUNTIME_CONFIG = new InjectionToken<RuntimeConfig>('RUNTIME_CONFIG');

/** true quando o backend simulado (MSW) está ativo neste build. */
export const MOCK_MODE = new InjectionToken<boolean>('MOCK_MODE', { factory: () => false });

declare global {
  interface Window {
    /** Disparado pelo index.html antes do JS do app (ganha uma ida e volta). */
    __sosConfig?: Promise<Partial<RuntimeConfig> | null>;
  }
}

export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const early = await window.__sosConfig?.catch(() => null);
    let json = early ?? null;
    if (!json) {
      const res = await fetch('config.json', { cache: 'no-store' });
      if (!res.ok) return DEFAULT_RUNTIME_CONFIG;
      json = (await res.json()) as Partial<RuntimeConfig>;
    }
    return {
      ...DEFAULT_RUNTIME_CONFIG,
      ...json,
      features: { ...DEFAULT_RUNTIME_CONFIG.features, ...(json.features ?? {}) },
    };
  } catch {
    return DEFAULT_RUNTIME_CONFIG;
  }
}
