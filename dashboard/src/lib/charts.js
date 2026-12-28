// Register Chart.js pieces once; pages just import this file for the side effect.
import {
  Chart,
  ArcElement,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

Chart.register(ArcElement, BarElement, CategoryScale, Filler, Legend, LineElement, LinearScale, PointElement, Tooltip);

// Crisp output: render the canvas at 2x or more even on 1x screens (browser zoom, scaled displays), and match the app font.
Chart.defaults.devicePixelRatio = Math.max(2, window.devicePixelRatio || 1);
Chart.defaults.font.family = "'Urbanist Variable', system-ui, sans-serif";
Chart.defaults.elements.line.borderCapStyle = 'round';
Chart.defaults.elements.line.borderJoinStyle = 'round';

// Vertical gradient under a line, for area charts.
export const areaGradient = (color) => (ctx) => {
  const { ctx: c, chartArea } = ctx.chart;
  if (!chartArea) return 'transparent';
  const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  g.addColorStop(0, color + '55');
  g.addColorStop(1, color + '00');
  return g;
};
