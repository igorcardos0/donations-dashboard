import type { PanelNote, PixelRoute, UtmifyToken } from '@core/models';

export type MockUtmifyToken = UtmifyToken & { token: string };
export type MockPixelRoute = PixelRoute & { token: string };

const t = '2026-05-01T12:00:00.000Z';

export const SEED_UTMIFY_TOKENS: MockUtmifyToken[] = [
  { id: 1, label: 'SOS Animal Help — principal', token: 'utm_live_8b1d2c3a4f5e6d7c9f3a', tokenPreview: '…9f3a', isActive: true, createdAt: t, updatedAt: t },
  { id: 2, label: 'Lar dos Bigodes', token: 'utm_live_1a2b3c4d5e6f708141be', tokenPreview: '…41be', isActive: true, createdAt: t, updatedAt: t },
  { id: 3, label: 'Kind Paws (conta US)', token: 'utm_live_0e9d8c7b6a5f4e3d7c20', tokenPreview: '…7c20', isActive: true, createdAt: t, updatedAt: t },
  { id: 4, label: 'Antiga — desativada', token: 'utm_live_dead0000beef11112222', tokenPreview: '…2222', isActive: false, createdAt: t, updatedAt: t },
];

export const SEED_PIXEL_ROUTES: MockPixelRoute[] = [
  { id: 1, funnel: 'PATAS_DO_SOL', matchValue: 'LUNA', pixelId: '1029384756102938', token: 'EAAG-luna-token-000111', tokenPreview: '…0111', isActive: true, createdAt: t, updatedAt: t },
  { id: 2, funnel: 'PATAS_DO_SOL', matchValue: 'CASTRA', pixelId: '5647382910564738', token: 'EAAG-castra-token-222333', tokenPreview: '…2333', isActive: true, createdAt: t, updatedAt: t },
  { id: 3, funnel: 'PATAS_DO_SOL', matchValue: null, pixelId: '9988776655443322', token: 'EAAG-geral-token-444555', tokenPreview: '…4555', isActive: true, createdAt: t, updatedAt: t },
  { id: 4, funnel: 'LAR_DOS_BIGODES', matchValue: null, pixelId: '1122334455667788', token: 'EAAG-bigodes-token-666777', tokenPreview: '…6777', isActive: true, createdAt: t, updatedAt: t },
  { id: 5, funnel: 'KIND_PAWS', matchValue: 'US', pixelId: '2233445566778899', token: 'EAAG-kind-token-888999', tokenPreview: '…8999', isActive: true, createdAt: t, updatedAt: t },
  { id: 6, funnel: 'KIND_PAWS', matchValue: 'ES', pixelId: '3344556677889900', token: 'EAAG-kind-es-token-000222', tokenPreview: '…0222', isActive: false, createdAt: t, updatedAt: t },
];

export const SEED_NOTES: PanelNote[] = [
  {
    id: 1,
    key: 'conferencia-diaria',
    title: 'Conferência diária',
    content:
      '1. Abrir Doações > Pagos (Hoje).\n2. Conferir com o extrato do InfoPago.\n3. Pagamentos sem envio: abrir a gaveta e usar "Enviar pendentes".',
    createdAt: '2026-08-02T12:00:00.000Z',
    updatedAt: '2026-09-20T12:00:00.000Z',
  },
  {
    id: 2,
    key: 'fuso-kind-paws',
    title: 'Kind Paws usa GMT-7',
    content: 'O dashboard da Utmify da Kind Paws está em GMT-7. Para bater os números, use "Dia no fuso da Utmify".',
    createdAt: '2026-07-16T12:00:00.000Z',
    updatedAt: '2026-07-16T12:00:00.000Z',
  },
];
