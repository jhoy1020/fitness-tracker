import { useMemo } from 'react'
import type { EChartsCoreOption } from 'echarts/core'
import { formatWeight, fromKg, localWeekStartKey, type WeightUnit } from '@fitness/core'
import { useCalendar, useGoals, useNow, useRecentPrs, useSettings, useWorkouts } from '../hooks.js'
import { EChart } from '../charts/EChart.js'
import { chart, tooltipDefaults } from '../charts/theme.js'

const PR_LABEL: Record<string, string> = {
  weight: 'Weight PR',
  e1rm: 'e1RM PR',
  session_volume: 'Volume PR',
  reps_at_weight: 'Rep PR',
}

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card" style={{ flex: 1, marginBottom: 0 }}>
      <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 700 }}>{value}</div>
      {hint && <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>{hint}</div>}
    </div>
  )
}

export function DashboardView({ onGoToProgress }: { onGoToProgress: () => void }) {
  const { data: workouts } = useWorkouts()
  const { data: calendar } = useCalendar()
  const { data: recentPrs } = useRecentPrs(8)
  const { data: goals } = useGoals()
  const { data: settings } = useSettings()
  const unit: WeightUnit = settings?.displayUnit ?? 'lb'
  const now = useNow()

  const thisWeek = useMemo(() => {
    const tz = -new Date(now).getTimezoneOffset()
    const weekKey = localWeekStartKey(now, tz)
    const inWeek = (workouts ?? []).filter((w) => localWeekStartKey(w.startTime, tz) === weekKey)
    return {
      workouts: inWeek.length,
      sets: inWeek.reduce((n, w) => n + w.setCount, 0),
      volumeKg: inWeek.reduce((n, w) => n + w.totalVolumeKg, 0),
    }
  }, [workouts, now])

  const prsLast30 = useMemo(() => {
    const cutoff = now - 30 * 86_400_000
    return (recentPrs ?? []).filter((pr) => pr.achievedAt >= cutoff).length
  }, [recentPrs, now])

  const calendarOption = useMemo<EChartsCoreOption | null>(() => {
    if (!calendar || calendar.length === 0) return null
    const end = new Date(now)
    const start = new Date(end.getTime() - 182 * 86_400_000)
    const max = Math.max(...calendar.map((d) => d.setCount), 1)
    return {
      backgroundColor: 'transparent',
      tooltip: {
        ...tooltipDefaults,
        formatter: (params: { value: [string, number] }) =>
          `${params.value[0]}: ${params.value[1]} sets`,
      },
      visualMap: {
        min: 0,
        max,
        show: false,
        inRange: { color: chart.heatRamp },
      },
      calendar: {
        top: 24,
        left: 36,
        right: 8,
        cellSize: ['auto', 14],
        range: [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)],
        itemStyle: { color: '#222933', borderColor: chart.surface, borderWidth: 2 },
        splitLine: { show: false },
        dayLabel: { color: chart.inkMuted, fontSize: 10, firstDay: 1 },
        monthLabel: { color: chart.inkSecondary, fontSize: 10 },
        yearLabel: { show: false },
      },
      series: [
        {
          type: 'heatmap',
          coordinateSystem: 'calendar',
          data: calendar.map((d) => [d.date, d.setCount]),
        },
      ],
    }
  }, [calendar, now])

  const activeGoals = (goals ?? []).filter((g) => g.goal.isActive && !g.achieved)

  return (
    <div>
      <div className="page-header">
        <h1>Dashboard</h1>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
        <StatTile label="Workouts this week" value={String(thisWeek.workouts)} />
        <StatTile label="Sets this week" value={String(thisWeek.sets)} />
        <StatTile
          label="Volume this week"
          value={`${Math.round(fromKg(thisWeek.volumeKg, unit)).toLocaleString()}`}
          hint={unit}
        />
        <StatTile label="PRs in last 30 days" value={String(prsLast30)} />
      </div>

      <div className="card">
        <div className="section-title" style={{ marginTop: 0 }}>
          Training days (last 6 months)
        </div>
        {calendarOption ? (
          <EChart option={calendarOption} height={150} />
        ) : (
          <div className="empty-state">No training history yet.</div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div className="card" style={{ flex: 1 }}>
          <div className="section-title" style={{ marginTop: 0 }}>
            Recent PRs
          </div>
          {(recentPrs ?? []).length === 0 && (
            <p style={{ color: 'var(--muted)' }}>PRs will appear once you have some history.</p>
          )}
          {(recentPrs ?? []).map((pr, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, padding: '5px 0', fontSize: 13 }}>
              <span className="chip">{PR_LABEL[pr.type] ?? pr.type}</span>
              <span>{pr.exerciseName}</span>
              <strong>
                {pr.type === 'reps_at_weight'
                  ? `${pr.value} reps @ ${formatWeight(pr.weightKg ?? 0, unit)} ${unit}`
                  : `${formatWeight(pr.value, unit)} ${unit}`}
              </strong>
              <span style={{ flex: 1 }} />
              <span style={{ color: 'var(--muted)' }}>
                {new Date(pr.achievedAt).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>

        <div className="card" style={{ flex: 1 }}>
          <div className="section-title" style={{ marginTop: 0 }}>
            Active goals
          </div>
          {activeGoals.length === 0 && (
            <p style={{ color: 'var(--muted)' }}>
              No active goals.{' '}
              <button className="btn ghost small" onClick={onGoToProgress}>
                Set one from the Progress page →
              </button>
            </p>
          )}
          {activeGoals.map((goal) => (
            <div key={goal.goal.id} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', gap: 8, fontSize: 13, marginBottom: 4 }}>
                <span>{goal.exerciseName}</span>
                <span style={{ color: 'var(--muted)' }}>
                  {goal.currentValue !== null && goal.goal.metric !== 'reps_at_weight'
                    ? `${formatWeight(goal.currentValue, unit)} / ${formatWeight(goal.goal.targetValue, unit)} ${unit}`
                    : goal.currentValue !== null
                      ? `${Math.round(goal.currentValue)} / ${Math.round(goal.goal.targetValue)} reps`
                      : ''}
                </span>
                <span style={{ flex: 1 }} />
                {goal.goal.targetDate && (
                  <span style={{ color: 'var(--muted)', fontSize: 12 }}>
                    {new Date(goal.goal.targetDate).toLocaleDateString()}
                  </span>
                )}
              </div>
              <div
                style={{ background: 'var(--surface-2)', borderRadius: 6, height: 6, overflow: 'hidden' }}
              >
                <div
                  style={{
                    width: `${Math.round((goal.fraction ?? 0) * 100)}%`,
                    background: 'var(--accent)',
                    height: '100%',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
