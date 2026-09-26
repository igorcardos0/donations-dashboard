import { launchBadge, milestoneStates, remainingLabel, signalLabel } from './sentinel';

const start = '2026-09-25T12:00:00.000Z';
const t = (min: number) => new Date(start).getTime() + min * 60_000;

describe('Sentinela no painel', () => {
  it('rótulos dos sinais em pt-BR (desconhecido passa como veio)', () => {
    expect(signalLabel('gateway_parado')).toBe('Meio de pagamento parado');
    expect(signalLabel('novo_sinal')).toBe('novo_sinal');
  });

  it('tempo restante', () => {
    const endsAt = new Date(t(1440)).toISOString();
    expect(remainingLabel(endsAt, t(600))).toBe('14 h restantes');
    expect(remainingLabel(endsAt, t(1400))).toBe('40 min restantes');
    expect(remainingLabel(endsAt, t(1441))).toBe('encerrando');
  });

  it('estado dos marcos: feitos, o próximo, pendentes e pulados', () => {
    const m15 = { key: '15m' as const, at: start, verdict: 'ok' as const, summary: 'ok', lines: [], numbers: {} };
    const watching = milestoneStates({ startedAt: start, status: 'watching', milestones: [m15] });
    expect(watching.map((m) => m.state.kind)).toEqual(['done', 'next', 'pending', 'pending']);
    expect(watching[1].state).toEqual({ kind: 'next', dueAt: t(60) });
    const closed = milestoneStates({ startedAt: start, status: 'closed', milestones: [m15] });
    expect(closed.map((m) => m.state.kind)).toEqual(['done', 'skipped', 'skipped', 'skipped']);
  });

  it('selo do lançamento', () => {
    const endsAt = new Date(t(1440)).toISOString();
    expect(launchBadge({ status: 'watching', verdict: null, endsAt }, t(60)).text).toBe('Em observação · 23 h restantes');
    expect(launchBadge({ status: 'done', verdict: 'ok', endsAt }, t(2000))).toEqual({ text: 'Saudável', tone: 'good' });
    expect(launchBadge({ status: 'done', verdict: 'attention', endsAt }, t(2000)).tone).toBe('warning');
    expect(launchBadge({ status: 'closed', verdict: null, endsAt }, t(100)).tone).toBe('muted');
  });
});
