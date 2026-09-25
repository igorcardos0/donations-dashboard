/** Registros manuais, atribuição do app e notas — portado de webhooks-next-front/src/lib. */

export type ManualFieldType = 'text' | 'number' | 'boolean' | 'cnpj' | 'whatsapp';

export type ManualField = {
  id: number;
  key: string;
  label: string;
  type: ManualFieldType;
  position: number;
  required: boolean;
};

export type ManualRecord = {
  id: number;
  createdAt: string;
  data: Record<string, unknown>;
};

export type CreateManualFieldPayload = {
  label: string;
  type: ManualFieldType;
  required: boolean;
  key?: string;
};

export type UpdateManualFieldPayload = {
  label?: string;
  type?: ManualFieldType;
  required?: boolean;
  isActive?: boolean;
  position?: number;
};

export type AppRedirectRecord = {
  cid: string;
  funnelSlug: string;
  /** 'redirect' | 'paid' */
  event: string;
  platform: string | null;
  ip: string | null;
  userAgent: string | null;
  tz: string | null;
  lang: string | null;
  screen: string | null;
  storeUrl: string | null;
  pageUrl: string | null;
  paidAt: string | null;
  amountCents: number | null;
  donorName: string | null;
  donorEmail: string | null;
  txid: string | null;
  matchType: string | null;
  confidence: string | null;
  data: string;
  updatedAt: string;
};

export type PanelNote = {
  id: number;
  key: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
};
