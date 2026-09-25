/**
 * Microsoft Clarity — contrato de /api/clarity (backend: src/clarity/clarity.service.ts
 * e clarity.metrics.ts). Os números vêm de snapshots diários da Data Export API do
 * Clarity (janela móvel de 24 h por coleta, máx. 10 chamadas/dia/projeto).
 * Qualquer número pode vir null quando o Clarity não mandou o campo.
 */

export type ClarityConfig =
  | { configured: false }
  | {
      configured: true;
      projectId: string;
      /** Só os 4 últimos caracteres do token (o token nunca volta). */
      tokenHint: string;
      isActive: boolean;
      /** Teto de chamadas por dia (a API do Clarity permite 10). */
      dailyCallBudget: number;
      callsToday: number;
      /** YYYY-MM-DD (fuso de SP) da última coleta. */
      lastSnapshotDate: string | null;
    };

export type ClarityEventStat = {
  /** Total de ocorrências (ex.: nº de cliques de raiva). */
  events: number | null;
  /** Sessões que tiveram o evento. */
  sessions: number | null;
  /** % das sessões do recorte com o evento (0–100). */
  sessionsPct: number | null;
};

export type ClarityKpis = {
  sessions: number | null;
  botSessions: number | null;
  users: number | null;
  pagesPerSession: number | null;
  /** Rolagem média (0–100). */
  scrollDepth: number | null;
  /** Tempo ativo médio por sessão, em segundos. */
  engagementTime: number | null;
  dead: ClarityEventStat;
  rage: ClarityEventStat;
  quickback: ClarityEventStat;
  scriptError: ClarityEventStat;
  errorClick: ClarityEventStat;
  excessiveScroll: ClarityEventStat;
};

export type ClarityGroupRow = {
  key: string;
  /** Valor de cada dimensão (ex.: { Device: 'Mobile' } ou { URL: 'https://…' }). */
  labels: Record<string, string>;
  sessions: number | null;
  dead: ClarityEventStat;
  rage: ClarityEventStat;
  quickback: ClarityEventStat;
  scriptError: ClarityEventStat;
  errorClick: ClarityEventStat;
  scrollDepth: number | null;
  engagementTime: number | null;
};

export type ClaritySummary =
  | { ok: true; configured: false }
  | {
      ok: true;
      configured: true;
      config: Extract<ClarityConfig, { configured: true }>;
      windowDays: number;
      snapshotDate: string | null;
      /** Dias com coleta disponível (mais recente primeiro). */
      availableDates: string[];
      hasData: boolean;
      /** Recortes em que o Clarity cortou a resposta em 1.000 linhas. */
      truncated: string[];
      kpis: ClarityKpis | null;
      devices: ClarityGroupRow[];
      sources: ClarityGroupRow[];
    };

export type ClarityPageSort = 'rage' | 'dead' | 'quickback' | 'errors' | 'sessions';

export type ClarityPages =
  | { ok: true; configured: false; pages: [] }
  | {
      ok: true;
      configured: true;
      windowDays: number;
      snapshotDate: string | null;
      minSessions: number;
      totalUrls: number;
      truncated: boolean;
      pages: ClarityGroupRow[];
    };

export type ClarityConfigPayload = {
  projectId: string;
  /** Ausente = mantém o token salvo. */
  token?: string;
  isActive?: boolean;
  dailyCallBudget?: number;
};

export type ClaritySyncResult = {
  slug: string;
  snapshotDate: string;
  windowDays: number;
  dryRun: boolean;
  plans: { dimensions: string; status: 'ok' | 'skipped' | 'dry-run' | 'budget' | 'error'; metrics?: number; rows?: number; message?: string }[];
};
