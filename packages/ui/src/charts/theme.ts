/**
 * Chart color roles for the app's dark surface (#1a1f26). The two series hues
 * are the reference dark-mode categorical slots, validated for CVD separation
 * (ΔE 69.8) and ≥3:1 contrast against the surface.
 */
export const chart = {
  series1: '#3987e5', // blue — primary metric (e1RM, volume)
  series2: '#199e70', // aqua — secondary metric (top-set weight)
  inkPrimary: '#e6edf3',
  inkSecondary: '#8b98a5',
  inkMuted: '#5b6672',
  grid: '#2a323c',
  axis: '#38414c',
  surface: '#1a1f26',
  /** Sequential blue ramp for the calendar heatmap, low→high on a dark surface. */
  heatRamp: ['#104281', '#1c5cab', '#2a78d6', '#5598e7', '#86b6ef'],
  /** Reference line (goal target) — neutral ink, not a series color. */
  reference: '#8b98a5',
} as const

export const axisDefaults = {
  axisLine: { lineStyle: { color: chart.axis } },
  axisLabel: { color: chart.inkSecondary, fontSize: 11 },
  splitLine: { lineStyle: { color: chart.grid } },
  axisTick: { show: false },
} as const

export const tooltipDefaults = {
  backgroundColor: '#222933',
  borderColor: chart.grid,
  textStyle: { color: chart.inkPrimary, fontSize: 12 },
} as const
