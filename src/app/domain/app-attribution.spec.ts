import type { AppRedirectRecord } from '@core/models';
import { appPlatformLabel, appStatus, appSummary } from './app-attribution';

const r = (p: Partial<AppRedirectRecord>) => ({ event: 'redirect', confidence: null, amountCents: null, ...p }) as AppRedirectRecord;

describe('atribuição do app', () => {
  it('status', () => {
    expect(appStatus(r({ event: 'paid', confidence: 'low' }))).toBe('paid_low');
    expect(appStatus(r({ event: 'paid', confidence: 'high' }))).toBe('paid');
    expect(appStatus(r({}))).toBe('pending');
    expect(appPlatformLabel('ios')).toBe('iOS');
    expect(appPlatformLabel(null)).toBe('—');
  });
  it('resumo', () => {
    expect(appSummary([r({ event: 'paid', amountCents: 5000 }), r({})])).toEqual({ redirects: 2, donated: 1, rate: 0.5, valueCents: 5000 });
  });
});
