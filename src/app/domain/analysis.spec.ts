import type { SegmentRow } from '@core/models';
import { comparisonOf, confidentGain, formatIndex, formatPp, recoverableTotal } from './analysis';

const seg = (p: Partial<SegmentRow>): SegmentRow =>
  ({
    key: 'k',
    label: 'Chrome · Android ≤12',
    delta: -0.1,
    restConversion: 0.22,
    confidence: 'alta',
    potentialPaid: 40,
    potentialValueCents: 200_000,
    peerLabel: 'Chrome · Android 13+',
    peerConversion: 0.25,
    peerDelta: -0.15,
    peerPotentialPaid: 60,
    peerPotentialValueCents: 300_000,
    peerConfidence: 'media',
    peerAvailable: true,
    action: 'x',
    ...p,
  }) as SegmentRow;

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

describe('Análise', () => {
  it('ganho confiável escolhe o maior entre par e resto', () => {
    expect(confidentGain(seg({}))).toEqual({ paid: 60, valueCents: 300_000, vsPeer: true });
    expect(confidentGain(seg({ peerConfidence: 'ruido' }))).toEqual({ paid: 40, valueCents: 200_000, vsPeer: false });
    expect(confidentGain(seg({ confidence: 'ruido', peerConfidence: 'ruido' })).paid).toBe(0);
    expect(recoverableTotal([seg({}), seg({ action: null, confidence: 'ruido', peerConfidence: 'ruido' })])).toEqual({ paid: 60, valueCents: 300_000, problems: 1 });
  });

  it('comparação e formatos', () => {
    expect(comparisonOf(seg({}), pct)).toEqual({ delta: '−15,0 pp', detail: 'vs Chrome · Android 13+ (25.0%) · provável', bad: true });
    expect(comparisonOf(seg({ action: null, delta: 0.02 }), pct).detail).toBe('acima da média — saudável');
    expect(formatPp(0.031)).toBe('+3,1 pp');
    expect(formatIndex(0.7)).toBe('−30%');
    expect(formatIndex(1)).toBe('0%');
  });
});
