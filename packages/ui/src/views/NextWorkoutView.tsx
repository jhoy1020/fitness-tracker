import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  formatWeight,
  fromKg,
  toKg,
  type DoubleProgressionConfig,
  type Recommendation,
  type WeightUnit,
} from '@fitness/core'
import { useApi } from '../api-context.js'
import { useGoals, useSettings } from '../hooks.js'

const EVENT_CHIP: Record<string, { label: string; color: string }> = {
  increase: { label: '↑ Weight up', color: 'var(--success)' },
  hold: { label: '→ Add reps', color: 'var(--accent)' },
  deload: { label: '↓ Deload', color: 'var(--warn)' },
  start: { label: 'Baseline', color: 'var(--muted)' },
}

function ConfigEditor({
  recommendation,
  unit,
  onClose,
}: {
  recommendation: Recommendation
  unit: WeightUnit
  onClose: () => void
}) {
  const api = useApi()
  const qc = useQueryClient()
  const { data: config } = useQuery({
    queryKey: ['recommendations', 'config', recommendation.exerciseId],
    queryFn: () => api.recommendations.getConfig(recommendation.exerciseId),
  })
  const save = useMutation({
    mutationFn: (updated: DoubleProgressionConfig) =>
      api.recommendations.setConfig(recommendation.exerciseId, updated),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recommendations'] })
      onClose()
    },
  })
  const [draft, setDraft] = useState<DoubleProgressionConfig | null>(null)
  const current = draft ?? config
  if (!current) return null

  const update = (patch: Partial<DoubleProgressionConfig>) => setDraft({ ...current, ...patch })
  const num = (v: string) => Math.max(1, Math.round(Number(v) || 1))

  return (
    <div className="form-row" style={{ marginTop: 10, alignItems: 'flex-end' }}>
      <label className="field">
        Sets
        <input
          style={{ width: 56 }}
          inputMode="numeric"
          value={current.targetSets}
          onChange={(e) => update({ targetSets: num(e.target.value) })}
        />
      </label>
      <label className="field">
        Rep range
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            style={{ width: 52 }}
            inputMode="numeric"
            value={current.repsMin}
            onChange={(e) => update({ repsMin: num(e.target.value) })}
          />
          –
          <input
            style={{ width: 52 }}
            inputMode="numeric"
            value={current.repsMax}
            onChange={(e) => update({ repsMax: num(e.target.value) })}
          />
        </div>
      </label>
      <label className="field">
        Increment ({unit})
        <input
          style={{ width: 70 }}
          inputMode="decimal"
          value={Number(fromKg(current.incrementKg, unit).toFixed(2))}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (Number.isFinite(v) && v > 0) update({ incrementKg: toKg(v, unit) })
          }}
        />
      </label>
      <label className="field">
        Deload %
        <input
          style={{ width: 60 }}
          inputMode="numeric"
          value={Math.round(current.deloadFraction * 100)}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (Number.isFinite(v) && v > 0 && v < 50) update({ deloadFraction: v / 100 })
          }}
        />
      </label>
      <button className="btn primary small" onClick={() => save.mutate(current)} disabled={save.isPending}>
        Save
      </button>
      <button className="btn ghost small" onClick={onClose}>
        Cancel
      </button>
    </div>
  )
}

function RecommendationCard({ rec, unit }: { rec: Recommendation; unit: WeightUnit }) {
  const [configOpen, setConfigOpen] = useState(false)
  const { data: goals } = useGoals()
  const goal = (goals ?? []).find((g) => g.goal.exerciseId === rec.exerciseId && g.goal.isActive)
  const chip = rec.lastEvent ? EVENT_CHIP[rec.lastEvent] : null

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <strong style={{ fontSize: 15 }}>{rec.exerciseName}</strong>
        {chip && <span style={{ color: chip.color, fontSize: 12 }}>{chip.label}</span>}
        <span style={{ flex: 1 }} />
        {rec.lastTrainedAt && (
          <span className="meta" style={{ color: 'var(--muted)' }}>
            last trained {new Date(rec.lastTrainedAt).toLocaleDateString()}
          </span>
        )}
        <button className="btn ghost small" onClick={() => setConfigOpen(!configOpen)}>
          ⚙
        </button>
      </div>

      {rec.prescription ? (
        <div style={{ fontSize: 20, fontWeight: 700, margin: '6px 0 2px' }}>
          {rec.prescription.sets} × {rec.prescription.repsMin}–{rec.prescription.repsMax} @{' '}
          {formatWeight(rec.prescription.weightKg, unit)} {unit}
        </div>
      ) : (
        <div style={{ color: 'var(--muted)', margin: '6px 0' }}>No prescription yet.</div>
      )}

      {rec.explanation.map((line, i) => (
        <div key={i} style={{ color: 'var(--muted)', fontSize: 12.5 }}>
          {line}
        </div>
      ))}
      {rec.plateau.plateaued && rec.plateau.message && (
        <div style={{ color: 'var(--warn)', fontSize: 12.5, marginTop: 4 }}>⚠ {rec.plateau.message}</div>
      )}
      {goal && goal.goal.targetDate && !goal.achieved && (
        <div
          style={{
            color: goal.pace === 'behind' ? 'var(--warn)' : 'var(--success)',
            fontSize: 12.5,
            marginTop: 4,
          }}
        >
          Goal{' '}
          {goal.goal.metric === 'reps_at_weight'
            ? `${Math.round(goal.goal.targetValue)} reps`
            : `${formatWeight(goal.goal.targetValue, unit)} ${unit}`}{' '}
          by {new Date(goal.goal.targetDate).toLocaleDateString()}:{' '}
          {goal.pace === 'behind'
            ? 'behind pace — consider smaller jumps or an extra weekly session'
            : goal.pace === 'no-data'
              ? 'not enough data to project yet'
              : 'on pace'}
        </div>
      )}

      {configOpen && (
        <ConfigEditor recommendation={rec} unit={unit} onClose={() => setConfigOpen(false)} />
      )}
    </div>
  )
}

export function NextWorkoutView() {
  const api = useApi()
  const { data: settings } = useSettings()
  const unit = settings?.displayUnit ?? 'lb'
  const { data: recommendations, isPending } = useQuery({
    queryKey: ['recommendations', 'nextWorkout'],
    queryFn: () => api.recommendations.nextWorkout(),
  })

  return (
    <div>
      <div className="page-header">
        <h1>Next Workout</h1>
      </div>
      <p style={{ color: 'var(--muted)', marginTop: 0 }}>
        Double-progression targets from your recent history: add reps until you top the range, then
        the weight goes up. Weights are rounded to what you can actually load.
      </p>
      {isPending && <div className="empty-state">Crunching your history…</div>}
      {!isPending && (recommendations ?? []).length === 0 && (
        <div className="empty-state">
          Nothing to recommend yet — log or import a few workouts first.
        </div>
      )}
      {(recommendations ?? []).map((rec) => (
        <RecommendationCard key={rec.exerciseId} rec={rec} unit={unit} />
      ))}
    </div>
  )
}
