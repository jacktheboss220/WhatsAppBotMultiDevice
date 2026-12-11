// Chart.js draws on <canvas>, so it can't use CSS classes: read the live theme tokens instead.
// Callers must re-render on theme change (call useTheme()) for this to pick up the new palette.
const v = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const chartTheme = () => ({
  accent: v('--accent'),
  success: v('--success'),
  warning: v('--warning'),
  danger: v('--danger'),
  purple: v('--purple'),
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
