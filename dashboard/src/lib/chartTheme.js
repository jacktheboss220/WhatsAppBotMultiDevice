// Series colors come from --chart-1..5 (accent, success, warning, purple, danger are just slot names). Chart.js draws on <canvas>, so it can't use CSS classes: read the live theme tokens instead.
// Callers must re-render on theme change (call useTheme()) for this to pick up the new palette.
const v = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const chartTheme = () => ({
  accent: v('--chart-1'),
  success: v('--chart-2'),
  warning: v('--chart-3'),
  danger: v('--chart-5'),
  purple: v('--chart-4'),
  surface: v('--s1'),
  tick: v('--muted'),
  label: v('--soft'),
  grid: v('--line'),
  tooltip: {
    backgroundColor: v('--s1'),
    borderColor: v('--line-hi'),
    borderWidth: 1,
    titleColor: v('--soft'),
    bodyColor: v('--ink'),
    padding: 10,
    cornerRadius: 8,
    boxWidth: 8,
    boxHeight: 8,
  },
});
