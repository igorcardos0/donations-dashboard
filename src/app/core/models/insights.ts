/**
 * "Checkouts que mais convertem" — contrato de POST /funnels/:slug/records/checkouts
 * (backend: src/insights). Checkout = página (domínio + 1º segmento do caminho).
 * Conversão = pagos pelo checkout ÷ (pendentes + pagos pelo checkout).
 */
/** Meio de pagamento escolhido no checkout, numa página. */
export interface CheckoutMethodStat {
  /** 'pix_infopago' | 'pix_woovi' | 'pix_transfeera' | 'pix_automatico' | 'cartao' | 'cartao_recorrente' | 'iugu' | 'sem_meio' | outro. */
  method: string;
  checkouts: number;
  paid: number;
  valueCents: number;
  /** Só no cartão (GiveWP): como os PAGOS pagaram ('stripe_payment_element', 'paypal'…). */
  paidBy: { gateway: string; paid: number }[];
}

export interface CheckoutPageStat {
  domain: string;
  /** 1º segmento do caminho ("" = raiz). */
  slug: string;
  url: string | null;
  checkouts: number;
  paid: number;
  valueCents: number;
  /** A mesma página nos 30 dias antes do período. */
  history: { checkouts: number; paid: number };
  /** Por meio de pagamento (mais checkouts primeiro). */
  methods: CheckoutMethodStat[];
}

export interface CheckoutBenchmark {
  /** Outros projetos e páginas (≥ 30 checkouts em 30 dias) da mesma região. */
  projects: number;
  pages: number;
  median: number;
  p75: number;
  best: number;
}

export interface CheckoutInsights {
  region: 'US' | 'BR';
  currency: string;
  pages: CheckoutPageStat[];
  benchmark: CheckoutBenchmark | null;
}
