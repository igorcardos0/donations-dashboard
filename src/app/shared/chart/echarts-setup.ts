/**
 * ECharts com tree-shaking: só os gráficos e componentes usados pelo painel.
 * Carregado sob demanda (provideEchartsCore com import dinâmico).
 */
import { BarChart, LineChart } from 'echarts/charts';
import { AriaComponent, DatasetComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, DatasetComponent, AriaComponent, CanvasRenderer]);

export default echarts;
