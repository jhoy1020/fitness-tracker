import { useMemo, useState } from 'react'
import type { EChartsCoreOption } from 'echarts/core'
import {
  formatWeight,
  fromKg,
  toKg,
  UNMAPPED_EXERCISE_ID,
  type Exercise,
  type GoalMetric,
  type GoalWithProgress,
  type WeightUnit,
} from '@fitness/core'
import {
  useCreateGoal,
  useDeleteGoal,
  useExerciseRecommendation,
  useExerciseRecords,
  useExerciseSeries,
  useExercises,
  useGoals,
  usePrEvents,
  useSettings,
  useWeeklyVolume,
} from '../hooks.js'
import { EChart } from '../charts/EChart.js'
import { axisDefaults, chart, tooltipDefaults } from '../charts/theme.js'
import { ExercisePicker } from '../components/ExercisePicker.js'

const PACE_LABEL: Record<string, { text: string; color: string }> = {
  ahead: { text: 'Ahead of pace', color: 'var(--success)' },
  'on-track': { text: 'On track', color: 'var(--success)' },
  behind: { text: 'Behind pace', color: 'var(--warn)' },
  'no-data': { text: 'Not enough data', color: 'var(--muted)' },
}

const METRIC_LABEL: Record<GoalMetric, string> = {
  e1rm: 'Estimated 1RM',
  weight: 'Top set weight',
  reps_at_weight: 'Reps at weight',
  weekly_volume: 'Weekly volume',
  rep_scheme: 'Sets × reps @ weight',
}

/** Human title for a goal, e.g. "5×5 @ 225 lb" or "Estimated 1RM → 315 lb". */
function goalTitle(goal: GoalWithProgress, unit: WeightUnit): string {
  const g = goal.goal
  if (g.metric === 'rep_scheme') {
    const weight = g.atWeightKg != null ? `${formatWeight(g.atWeightKg, unit)} ${unit}` : ''
    return `${Math.round(g.targetValue)}×${g.repsPerSet ?? '?'} @ ${weight}`
  }
  if (g.metric === 'reps_at_weight') {
    const weight = g.atWeightKg != null ? `${formatWeight(g.atWeightKg, unit)} ${unit}` : ''
    return `${Math.round(g.targetValue)} reps @ ${weight}`
  }
  const value =
    g.metric === 'weekly_volume' || g.metric === 'e1rm' || g.metric === 'weight'
      ? `${formatWeight(g.targetValue, unit)} ${unit}`
      : `${Math.round(g.targetValue)}`
  return `${METRIC_LABEL[g.metric]} → ${value}`
}

function GoalRow({ goal, unit }: { goal: GoalWithProgress; unit: WeightUnit }) {
  const deleteGoal = useDeleteGoal()
  const metric = goal.goal.metric
  const countMetric = metric === 'reps_at_weight' || metric === 'rep_scheme'
  const fmt = (v: number) =>
    countMetric
      ? metric === 'rep_scheme'
        ? `${Math.round(v)} sets`
        : `${Math.round(v)} reps`
      : `${formatWeight(v, unit)} ${unit}`
  const pace = PACE_LABEL[goal.achieved ? 'ahead' : goal.pace] ?? PACE_LABEL['no-data']!

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', marginBottom: 4 }}>
        <strong>{goalTitle(goal, unit)}</strong>
        {goal.goal.targetDate && (
          <span className="meta" style={{ color: 'var(--muted)' }}>
            by {new Date(goal.goal.targetDate).toLocaleDateString()}
          </span>
        )}
        <span style={{ color: pace.color, fontSize: 12 }}>
          {goal.achieved ? '✓ Achieved' : pace.text}
        </span>
        <span style={{ flex: 1 }} />
        <button
          className="btn ghost small"
          onClick={() => deleteGoal.mutate(goal.goal.id)}
          title="Delete goal"
        >
          ✕
        </button>
      </div>
      <div style={{ background: 'var(--surface-2)', borderRadius: 6, height: 8, overflow: 'hidden' }}>
        <div
          style={{
            width: `${Math.round((goal.fraction ?? 0) * 100)}%`,
            background: goal.achieved ? 'var(--success)' : 'var(--accent)',
            height: '100%',
          }}
        />
      </div>
      <div className="meta" style={{ color: 'var(--muted)', marginTop: 3, fontSize: 12 }}>
        {goal.currentValue !== null
          ? `Best so far: ${fmt(goal.currentValue)}${metric === 'rep_scheme' ? ` of ${Math.round(goal.goal.targetValue)}` : ''}`
          : 'No data yet'}
        {/* Trend projection only makes sense for the load-based metrics. */}
        {(metric === 'e1rm' || metric === 'weight') && goal.projectedAchieveDate && !goal.achieved && (
          <> · projected to hit target ~{new Date(goal.projectedAchieveDate).toLocaleDateString()}</>
        )}
        {(metric === 'e1rm' || metric === 'weight') &&
          goal.projectedValueAtTarget !== null &&
          !goal.achieved && (
            <> · trend says {fmt(Math.max(0, goal.projectedValueAtTarget))} by the deadline</>
          )}
      </div>
    </div>
  )
}

function NewGoalForm({ exercise, unit }: { exercise: Exercise; unit: WeightUnit }) {
  const createGoal = useCreateGoal()
  const [metric, setMetric] = useState<GoalMetric>('rep_scheme')
  const [target, setTarget] = useState('')
  const [atWeight, setAtWeight] = useState('')
  const [sets, setSets] = useState('5')
  const [reps, setReps] = useState('5')
  const [date, setDate] = useState('')

  const isWeightMetric = metric === 'e1rm' || metric === 'weight' || metric === 'weekly_volume'
  const canSubmit =
    metric === 'rep_scheme'
      ? Number(sets) > 0 && Number(reps) > 0 && Number(atWeight) > 0
      : Number(target) > 0

  const submit = () => {
    if (!canSubmit) return
    if (metric === 'rep_scheme') {
      createGoal.mutate(
        {
          exerciseId: exercise.id,
          metric,
          targetValue: Math.round(Number(sets)),
          repsPerSet: Math.round(Number(reps)),
          atWeightKg: toKg(Number(atWeight), unit),
          targetDate: date ? new Date(`${date}T12:00:00`).getTime() : null,
        },
        { onSuccess: () => setAtWeight('') },
      )
      return
    }
    const targetNum = Number(target)
    createGoal.mutate(
      {
        exerciseId: exercise.id,
        metric,
        targetValue: isWeightMetric ? toKg(targetNum, unit) : Math.round(targetNum),
        atWeightKg:
          metric === 'reps_at_weight' && Number(atWeight) > 0 ? toKg(Number(atWeight), unit) : null,
        targetDate: date ? new Date(`${date}T12:00:00`).getTime() : null,
      },
      { onSuccess: () => setTarget('') },
    )
  }

  return (
    <div className="form-row" style={{ marginTop: 12 }}>
      <label className="field">
        Goal type
        <select value={metric} onChange={(e) => setMetric(e.target.value as GoalMetric)}>
          {Object.entries(METRIC_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      {metric === 'rep_scheme' ? (
        <>
          <label className="field">
            Sets
            <input
              style={{ width: 56 }}
              inputMode="numeric"
              value={sets}
              onChange={(e) => setSets(e.target.value)}
            />
          </label>
          <label className="field">
            Reps / set
            <input
              style={{ width: 64 }}
              inputMode="numeric"
              value={reps}
              onChange={(e) => setReps(e.target.value)}
            />
          </label>
          <label className="field">
            At weight ({unit})
            <input
              style={{ width: 90 }}
              inputMode="decimal"
              value={atWeight}
              onChange={(e) => setAtWeight(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          {metric === 'reps_at_weight' && (
            <label className="field">
              At weight ({unit})
              <input
                style={{ width: 90 }}
                inputMode="decimal"
                value={atWeight}
                onChange={(e) => setAtWeight(e.target.value)}
              />
            </label>
          )}
          <label className="field">
            Target {isWeightMetric ? `(${unit})` : '(reps)'}
            <input
              style={{ width: 90 }}
              inputMode="decimal"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
        </>
      )}

      <label className="field">
        Target date (optional)
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <button className="btn primary" onClick={submit} disabled={!canSubmit || createGoal.isPending}>
        Set goal
      </button>
    </div>
  )
}

export function ProgressView() {
  const { data: exercises } = useExercises()
  const { data: settings } = useSettings()
  const unit = settings?.displayUnit ?? 'lb'

  const [exerciseId, setExerciseId] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)

  const selectable = useMemo(
    () => (exercises ?? []).filter((e) => e.id !== UNMAPPED_EXERCISE_ID),
    [exercises],
  )
  const exercise =
    selectable.find((e) => e.id === exerciseId) ??
    selectable.find((e) => e.name === 'Barbell Bench Press') ??
    selectable[0]

  const { data: series } = useExerciseSeries(exercise?.id ?? null)
  const { data: prEvents } = usePrEvents(exercise?.id ?? null)
  const { data: weekly } = useWeeklyVolume(exercise?.id ?? null)
  const { data: records } = useExerciseRecords(exercise?.id ?? null)
  const { data: recommendation } = useExerciseRecommendation(exercise?.id ?? null)
  const { data: goals } = useGoals()

  const exerciseGoals = useMemo(
    () => (goals ?? []).filter((g) => g.goal.exerciseId === exercise?.id && g.goal.isActive),
    [goals, exercise],
  )

  // A goal for this movement (rep-scheme preferred) tailors the suggestion.
  const drivingGoal = useMemo(
    () =>
      exerciseGoals.find((g) => g.goal.metric === 'rep_scheme' && !g.achieved) ??
      exerciseGoals.find((g) => !g.achieved) ??
      null,
    [exerciseGoals],
  )

  const progressOption = useMemo<EChartsCoreOption | null>(() => {
    if (!series || series.length === 0) return null
    const e1rmData = series
      .filter((p) => p.bestE1rmKg !== null)
      .map((p) => [p.startTime, Number(fromKg(p.bestE1rmKg!, unit).toFixed(1))])
    const weightData = series
      .filter((p) => p.topSetWeightKg !== null)
      .map((p) => [p.startTime, Number(fromKg(p.topSetWeightKg!, unit).toFixed(1))])

    const e1rmPrs = (prEvents ?? []).filter((e) => e.type === 'e1rm')
    const markPoints = e1rmPrs.map((event) => ({
      coord: [event.achievedAt, Number(fromKg(event.value, unit).toFixed(1))],
      symbol: 'pin',
      symbolSize: 34,
      itemStyle: { color: chart.series1, borderColor: chart.surface, borderWidth: 2 },
      label: { show: true, formatter: 'PR', color: '#fff', fontSize: 9, fontWeight: 'bold' },
    }))

    // Goal target + projection for the first dated e1RM/weight goal.
    const chartGoal = exerciseGoals.find(
      (g) => (g.goal.metric === 'e1rm' || g.goal.metric === 'weight') && g.goal.targetDate !== null,
    )
    const extraSeries: Record<string, unknown>[] = []
    let markLine: Record<string, unknown> | undefined
    if (chartGoal) {
      const target = Number(fromKg(chartGoal.goal.targetValue, unit).toFixed(1))
      markLine = {
        silent: true,
        symbol: 'none',
        lineStyle: { color: chart.reference, type: 'dashed', width: 1 },
        label: {
          formatter: `Goal ${target} ${unit}`,
          color: chart.inkSecondary,
          fontSize: 10,
          position: 'insideEndTop',
        },
        data: [{ yAxis: target }],
      }
      if (chartGoal.projection) {
        extraSeries.push({
          name: 'Projection',
          type: 'line',
          data: chartGoal.projection.map(([t, v]) => [t, Number(fromKg(v, unit).toFixed(1))]),
          lineStyle: { type: 'dashed', width: 2, color: chart.series1, opacity: 0.55 },
          itemStyle: { color: chart.series1, opacity: 0.55 },
          symbol: 'none',
          endLabel: {
            show: true,
            formatter: 'projected',
            color: chart.inkSecondary,
            fontSize: 10,
          },
          tooltip: { show: false },
        })
      }
    }

    return {
      backgroundColor: 'transparent',
      legend: {
        top: 0,
        textStyle: { color: chart.inkSecondary, fontSize: 11 },
        data: ['Est. 1RM', 'Top set'],
      },
      grid: { left: 48, right: 70, top: 32, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross', label: { backgroundColor: '#222933' } },
        ...tooltipDefaults,
        valueFormatter: (v: unknown) => `${v} ${unit}`,
      },
      xAxis: { type: 'time', ...axisDefaults, splitLine: { show: false } },
      yAxis: {
        type: 'value',
        name: unit,
        nameTextStyle: { color: chart.inkSecondary },
        scale: true,
        ...axisDefaults,
      },
      series: [
        {
          name: 'Est. 1RM',
          type: 'line',
          data: e1rmData,
          lineStyle: { width: 2, color: chart.series1 },
          itemStyle: { color: chart.series1, borderColor: chart.surface, borderWidth: 2 },
          symbolSize: 8,
          markPoint: { data: markPoints },
          ...(markLine ? { markLine } : {}),
        },
        {
          name: 'Top set',
          type: 'line',
          data: weightData,
          lineStyle: { width: 2, color: chart.series2 },
          itemStyle: { color: chart.series2, borderColor: chart.surface, borderWidth: 2 },
          symbolSize: 8,
        },
        ...extraSeries,
      ],
    }
  }, [series, prEvents, exerciseGoals, unit])

  const volumeOption = useMemo<EChartsCoreOption | null>(() => {
    if (!weekly || weekly.length === 0) return null
    return {
      backgroundColor: 'transparent',
      grid: { left: 56, right: 16, top: 16, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        ...tooltipDefaults,
        valueFormatter: (v: unknown) => `${Math.round(Number(v)).toLocaleString()} ${unit}`,
      },
      xAxis: {
        type: 'category',
        data: weekly.map((w) => w.weekStart),
        ...axisDefaults,
        splitLine: { show: false },
      },
      yAxis: { type: 'value', ...axisDefaults },
      series: [
        {
          name: 'Weekly volume',
          type: 'bar',
          data: weekly.map((w) => Math.round(fromKg(w.volumeKg, unit))),
          itemStyle: { color: chart.series1, borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 26,
        },
      ],
    }
  }, [weekly, unit])

  const repMaxes = useMemo(() => {
    const rows = (records ?? []).filter((r) => r.recordType === 'rep_max' && r.repCount !== null)
    return rows.sort((a, b) => a.repCount! - b.repCount!)
  }, [records])

  if (!exercise) {
    return <div className="empty-state">No exercises yet — log or import a workout first.</div>
  }

  return (
    <div>
      <div className="page-header">
        <h1>Progress</h1>
        <span className="spacer" />
        <button className="btn" onClick={() => setPickerOpen(true)}>
          {exercise.name} ▾
        </button>
      </div>

      {recommendation?.prescription && (
        <div className="card" style={{ borderColor: 'var(--accent)' }}>
          <div className="section-title" style={{ marginTop: 0 }}>
            Next time you do {exercise.name}
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, margin: '2px 0' }}>
            {recommendation.prescription.sets} ×{' '}
            {recommendation.prescription.repsMin === recommendation.prescription.repsMax
              ? recommendation.prescription.repsMin
              : `${recommendation.prescription.repsMin}–${recommendation.prescription.repsMax}`}{' '}
            @ {formatWeight(recommendation.prescription.weightKg, unit)} {unit}
          </div>
          {recommendation.explanation.map((line, i) => (
            <div key={i} style={{ color: 'var(--muted)', fontSize: 12.5 }}>
              {line}
            </div>
          ))}
          {recommendation.plateau.plateaued && recommendation.plateau.message && (
            <div style={{ color: 'var(--warn)', fontSize: 12.5, marginTop: 4 }}>
              ⚠ {recommendation.plateau.message}
            </div>
          )}
          {drivingGoal && (
            <div style={{ color: 'var(--accent)', fontSize: 12.5, marginTop: 4 }}>
              Working toward your goal: {goalTitle(drivingGoal, unit)}
              {drivingGoal.goal.metric === 'rep_scheme' && drivingGoal.currentValue !== null && (
                <> — best so far {Math.round(drivingGoal.currentValue)} of {Math.round(drivingGoal.goal.targetValue)} sets.</>
              )}
            </div>
          )}
        </div>
      )}

      <div className="card">
        <div className="section-title" style={{ marginTop: 0 }}>
          Estimated 1RM &amp; top-set weight
        </div>
        {progressOption ? (
          <EChart option={progressOption} height={320} />
        ) : (
          <div className="empty-state">No logged sets for {exercise.name} yet.</div>
        )}
      </div>

      <div className="card">
        <div className="section-title" style={{ marginTop: 0 }}>
          Weekly volume ({unit})
        </div>
        {volumeOption ? (
          <EChart option={volumeOption} height={200} />
        ) : (
          <div className="empty-state">No volume data yet.</div>
        )}
      </div>

      <div className="card">
        <div className="section-title" style={{ marginTop: 0 }}>
          Goals
        </div>
        {exerciseGoals.length === 0 && (
          <p style={{ color: 'var(--muted)', marginTop: 0 }}>
            No active goals for {exercise.name}. Set one below — with a target date you'll get a
            projected trendline on the chart.
          </p>
        )}
        {exerciseGoals.map((goal) => (
          <GoalRow key={goal.goal.id} goal={goal} unit={unit} />
        ))}
        <NewGoalForm exercise={exercise} unit={unit} />
      </div>

      {repMaxes.length > 0 && (
        <div className="card">
          <div className="section-title" style={{ marginTop: 0 }}>
            Rep maxes
          </div>
          <table className="plain-table">
            <thead>
              <tr>
                <th>Reps</th>
                <th>Best weight</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {repMaxes.map((record) => (
                <tr key={record.repCount}>
                  <td>{record.repCount}</td>
                  <td>
                    {formatWeight(record.value, unit)} {unit}
                  </td>
                  <td className="meta">{new Date(record.achievedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pickerOpen && (
        <ExercisePicker
          onClose={() => setPickerOpen(false)}
          onPick={(picked) => {
            setExerciseId(picked.id)
            setPickerOpen(false)
          }}
        />
      )}
    </div>
  )
}
