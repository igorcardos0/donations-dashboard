/**
 * Registro de checkout/doação — portado de webhooks-next-front/src/lib/backend.ts.
 * Datas `data`, `paidAt`, `updatedAt`, `*SentAt` são hora de parede de São Paulo
 * serializadas como ISO "UTC" (formatar com timeZone UTC). `funnelEvents[].ts` é
 * instante UTC real.
 */
export type IshLunaRecord = {
  leadId: string;
  event: string;
  cause: string | null;
  message: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  amount: string | null;
  amountCents: number | null;
  currency: string | null;
  gateway: string | null;
  country: string | null;
  ip: string | null;
  eventTime: number | null;
  pageUrl: string | null;
  userAgent: string | null;
  fbc: string | null;
  fbp: string | null;
  fbclid: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  redirect: string | null;
  zip: string | null;
  city: string | null;
  state: string | null;
  data: string;
  // Como o webhook achou este registro. null = pago antes desta coluna existir.
  matchSource: 'lead_id' | 'first_name' | 'direct' | null;
  paidAt: string | null;
  utmifySentAt: string | null;
  capiSentAt: string | null;
  updatedAt: string;
  integrationId: string | null;
  // Funil comportamental do Pix (skill instrumentar-funil-comportamental-pix):
  // jornada pós-clique em 'Gerar Pix', um item por evento, em ordem cronológica.
  funnelEvents: FunnelEvent[] | null;
  // Estado ATUAL da taxa de cobertura de custos (checkbox 'Cobrir custos' do
  // forms.html) — reflete sempre o último toggle, mesmo depois do QR gerado.
  // null = nunca informado (registro anterior à coluna, ou funil sem o campo).
  feeCovered: boolean | null;
  /** Instantes UTC reais de `data` e `paidAt` (o backend manda junto; opcionais no mock). */
  dataUtc?: string | null;
  paidAtUtc?: string | null;
};

export type FunnelEvent = {
  event: string;
  ts: string;
  extra: Record<string, unknown> | null;
};
