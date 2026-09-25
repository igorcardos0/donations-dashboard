import { dashboardWindow, effectiveWindow, periodRange, previousWindow } from './periods';

// 23/09/2026 14:30 em São Paulo (17:30 UTC)
const NOW = Date.UTC(2026, 8, 23, 17, 30, 0);

describe('periods', () => {
  it('calcula os presets no fuso de SP', () => {
    expect(periodRange('today', NOW)).toEqual({ from: '2026-09-23', to: '2026-09-23' });
    expect(periodRange('yesterday', NOW)).toEqual({ from: '2026-09-22', to: '2026-09-22' });
    expect(periodRange('last7', NOW)).toEqual({ from: '2026-09-17', to: '2026-09-23' });
    expect(periodRange('thisMonth', NOW)).toEqual({ from: '2026-09-01', to: '2026-09-23' });
    expect(periodRange('lastMonth', NOW)).toEqual({ from: '2026-08-01', to: '2026-08-31' });
    expect(periodRange('max', NOW)).toBeNull();
  });

  it('usa o dia de SP mesmo quando já é outro dia em UTC', () => {
    // 23/09 22:00 em SP = 24/09 01:00 UTC
    const late = Date.UTC(2026, 8, 24, 1, 0, 0);
    expect(periodRange('today', late)).toEqual({ from: '2026-09-23', to: '2026-09-23' });
  });

  it('personalizado ordena as datas e aceita só uma ponta', () => {
    expect(periodRange('custom', NOW, { from: '2026-09-10', to: '2026-09-01' })).toEqual({ from: '2026-09-01', to: '2026-09-10' });
    expect(periodRange('custom', NOW, { from: '2026-09-10', to: null })).toEqual({ from: '2026-09-10', to: '2026-09-10' });
    expect(periodRange('custom', NOW, { from: null, to: null })).toBeNull();
  });

  it('janela do dashboard da Utmify em GMT-7 (caso verificado em 16/07/2026)', () => {
    expect(dashboardWindow({ from: '2026-07-16', to: '2026-07-16' }, -7)).toEqual({
      from: '2026-07-16 04:00:00',
      to: '2026-07-17 03:59:59',
    });
  });

  it('janela efetiva não desloca quando o fuso é o de Brasília', () => {
    expect(effectiveWindow({ from: '2026-07-16', to: '2026-07-16' }, -3)).toEqual({ from: '2026-07-16', to: '2026-07-16' });
    expect(effectiveWindow({ from: '2026-07-16', to: '2026-07-16' }, null)).toEqual({ from: '2026-07-16', to: '2026-07-16' });
  });

  it('comparação de hoje é "ontem até o mesmo horário"', () => {
    const prev = previousWindow({ from: '2026-09-23', to: '2026-09-23' }, 'today', NOW);
    expect(prev?.window).toEqual({ from: '2026-09-22 00:00:00', to: '2026-09-22 14:30:00' });
    expect(prev?.label).toBe('vs ontem no mesmo horário');
  });

  it('comparação de 7 dias usa os 7 dias anteriores', () => {
    const prev = previousWindow({ from: '2026-09-17', to: '2026-09-23' }, 'last7', Date.UTC(2026, 8, 25));
    expect(prev?.window).toEqual({ from: '2026-09-10 00:00:00', to: '2026-09-16 23:59:59' });
  });

  it('mês passado compara com o mês anterior inteiro', () => {
    const prev = previousWindow({ from: '2026-08-01', to: '2026-08-31' }, 'lastMonth', NOW);
    expect(prev?.window).toEqual({ from: '2026-07-01 00:00:00', to: '2026-07-31 23:59:59' });
  });

  it('todo o período não tem comparação', () => {
    expect(previousWindow({ from: '2026-01-01', to: '2026-09-23' }, 'max', NOW)).toBeNull();
  });
});
