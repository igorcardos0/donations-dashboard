/** Métricas de conversão por navegador/dispositivo — portado de webhooks-next-front/src/lib/metrics.ts. */

export type MetricRow = {
  value: string;
  label: string;
  records: number;
  paid: number;
  /** 0..1 */
  conversion: number;
  /** Participação nos registros classificáveis (0..1). */
  share: number;
  valueCents: number;
  ticketCents: number;
  /** Conversão do balde ÷ conversão da base. 1 = na média do projeto. */
  index: number;
  /** Pagos a mais se este recorte convertesse na taxa da base. */
  potentialPaid: number;
  potentialValueCents: number;
  lowSample: boolean;
};

export type MetricDimension = {
  key: string;
  label: string;
  hint: string;
  rows: MetricRow[];
};

export type Confidence = 'alta' | 'media' | 'ruido';

/** Segmento exclusivo: cada registro cai em exatamente um, então os ganhos são somáveis. */
export type SegmentRow = {
  key: string;
  label: string;
  origin: string;
  platform: string;
  records: number;
  paid: number;
  conversion: number;
  share: number;
  valueCents: number;
  ticketCents: number;
  /** Conversão de todo o resto do tráfego. */
  restConversion: number;
  delta: number;
  potentialPaid: number;
  potentialPaidLow: number;
  potentialPaidHigh: number;
  potentialValueCents: number;
  z: number;
  confidence: Confidence;
  /** Melhor segmento da MESMA plataforma (isola o efeito da origem). */
  peerLabel: string | null;
  peerConversion: number;
  peerDelta: number;
  peerPotentialPaid: number;
  peerPotentialValueCents: number;
  peerConfidence: Confidence;
  /** false = plataforma sem outro segmento p/ comparar (≠ "é o melhor"). */
  peerAvailable: boolean;
  /** Ação sugerida quando o segmento perde com confiança; null = saudável. */
  action: string | null;
};

export type UaMetrics = {
  funnel: { slug: string; name: string };
  currency: string;
  overall: {
    records: number;
    paid: number;
    conversion: number;
    valueCents: number;
    ticketCents: number;
    baseRecords: number;
    basePaid: number;
    baseConversion: number;
    noUaRecords: number;
    noUaPaid: number;
    botRecords: number;
    coverage: number;
  };
  dimensions: MetricDimension[];
  segments: SegmentRow[];
  /** Fração da base coberta pelos segmentos listados. */
  segmentCoverage: number;
  generatedAt: string;
  elapsedMs: number;
  cached: boolean;
};

export type UaMetricsParams = {
  dataFrom?: string | null;
  dataTo?: string | null;
  campaignIn?: string[] | null;
  campaignIncludeNull?: boolean;
  refresh?: boolean;
};

export type MetricsFunnel = { slug: string; name: string };
