/** Configurações do simulador, controladas pela DevToolbar e persistidas. */
export type LatencyMode = 'none' | 'normal' | 'slow' | 'very-slow';
export type SimSpeed = 'slow' | 'normal' | 'fast';

export interface MockSettings {
  latency: LatencyMode;
  /** 0..1 — probabilidade de um 500 em rotas que não são de auth. */
  errorRate: number;
  /** Regex opcional: só essas rotas falham. */
  errorPattern: string;
  simulatorOn: boolean;
  simulatorSpeed: SimSpeed;
  /** Faz o dispatch Utmify devolver `failed`. */
  utmifyFailure: boolean;
}

export const DEFAULT_SETTINGS: MockSettings = {
  latency: 'normal',
  errorRate: 0,
  errorPattern: '',
  simulatorOn: true,
  simulatorSpeed: 'normal',
  utmifyFailure: false,
};

export const LATENCY_RANGES: Record<LatencyMode, [number, number]> = {
  none: [0, 0],
  normal: [150, 400],
  slow: [1000, 2000],
  'very-slow': [3000, 3000],
};

/** Segundos entre novos checkouts do simulador. */
export const SIM_INTERVAL_S: Record<SimSpeed, number> = { slow: 45, normal: 20, fast: 5 };
