/** Lê as cores de gráfico do tema atual (CSS variables definidas em styles.css). */
export interface ChartTokens {
  series: string[];
  ordinal: string[];
  grid: string;
  axis: string;
  muted: string;
  text: string;
  textMuted: string;
  surface: string;
  border: string;
}

export function readChartTokens(): ChartTokens {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => v(`--chart-${i}`)),
    ordinal: [1, 2, 3, 4].map((i) => v(`--ordinal-${i}`)),
    grid: v('--chart-grid'),
    axis: v('--chart-axis'),
    muted: v('--chart-muted'),
    text: v('--foreground'),
    textMuted: v('--muted-foreground'),
    surface: v('--popover'),
    border: v('--border'),
  };
}
