/** Pixels Meta (CAPI) e tokens Utmify — portado de webhooks-next-front/src/lib/{pixels,utmify-tokens}.ts. */

/** O token NUNCA volta inteiro do backend na listagem — só `tokenPreview`. */
export type PixelRoute = {
  id: number;
  /** Grupo de pixels (antes "chave do projeto/funil"). */
  funnel: string;
  matchValue: string | null;
  pixelId: string;
  tokenPreview: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreatePixelRoutePayload = {
  funnel: string;
  matchValue: string | null;
  pixelId: string;
  token: string;
  isActive: boolean;
};

export type PixelRouteComboPayload = {
  matchValue: string | null;
  pixelId: string;
  token: string;
  isActive: boolean;
};

export type CreatePixelRoutesBatchPayload = {
  funnel: string;
  routes: PixelRouteComboPayload[];
};

export type UpdatePixelRoutePayload = {
  funnel?: string;
  matchValue?: string | null;
  pixelId?: string;
  token?: string;
  isActive?: boolean;
};

export type UtmifyToken = {
  id: number;
  label: string;
  tokenPreview: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

/** GET /utmify-tokens/:id/usage — abrigo e lugares (cenário, domínio, página). */
export type TokenUsage = {
  slug: string;
  name: string;
  places: string[];
};

export type CreateUtmifyTokenPayload = {
  label: string;
  token: string;
  isActive: boolean;
};

export type UpdateUtmifyTokenPayload = {
  label?: string;
  token?: string;
  isActive?: boolean;
};
