import { useMemo, useState } from 'react'
import {
  closestLoad,
  formatWeight,
  newId,
  type Bar,
  type Exercise,
  type Plate,
  type SetType,
  type WeightUnit,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@fitness/core'
import {
  useBars,
  useExercises,
  useLastPerformance,
  usePlates,
  useSaveWorkout,
  useSettings,
  useWorkout,
} from '../hooks.js'
import { useApi } from '../api-context.js'
import { createEmptyWorkout, createSet, createWorkoutExercise, fromDatetimeLocal, toDatetimeLocal } from '../workout-draft.js'
import { ExercisePicker } from '../components/ExercisePicker.js'
import { NumberInput, WeightInput } from '../components/WeightInput.js'

const SET_TYPES: Array<{ value: SetType; label: string }> = [
  { value: 'warmup', label: 'Warmup' },
  { value: 'working', label: 'Working' },
  { value: 'failure', label: 'Failure' },
  { value: 'drop', label: 'Drop' },
  { value: 'amrap', label: 'AMRAP' },
]

function SetRowView({
  set,
  index,
  unit,
  ghost,
  onChange,
  onRemove,
}: {
  set: WorkoutSet
  index: number
  unit: WeightUnit
  ghost: WorkoutSet | undefined
  onChange: (patch: Partial<WorkoutSet>) => void
  onRemove: () => void
}) {
  // Placeholder priority: engine target, then last session's ghost values.
  const ghostWeight =
    set.targetWeightKg != null
      ? formatWeight(set.targetWeightKg, unit)
      : ghost?.weightKg != null
        ? formatWeight(ghost.weightKg, unit)
        : undefined
  const ghostReps =
    set.targetReps != null ? String(set.targetReps) : ghost?.reps != null ? String(ghost.reps) : undefined

  return (
    <tr>
      <td>
        <span className="set-number">{index + 1}</span>
      </td>
      <td>
        <select
          value={set.setType}
          onChange={(e) => onChange({ setType: e.target.value as SetType })}
        >
          {SET_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </td>
      <td>
        <WeightInput
          key={`${set.id}-${unit}`}
          valueKg={set.weightKg}
          unit={unit}
          placeholder={ghostWeight}
          onCommit={(kg) => onChange({ weightKg: kg })}
        />
      </td>
      <td>
        <NumberInput
          key={set.id}
          value={set.reps}
          step={1}
          placeholder={ghostReps}
          onCommit={(reps) => onChange({ reps })}
        />
      </td>
      <td>
        <NumberInput
          key={`${set.id}-rpe`}
          className="rpe"
          value={set.rpe}
          placeholder="–"
          onCommit={(rpe) => onChange({ rpe })}
        />
      </td>
      <td>
        <button className="btn ghost small" title="Remove set" onClick={onRemove}>
          ✕
        </button>
      </td>
    </tr>
  )
}

function ExerciseCard({
  workoutExercise,
  exercise,
  workoutStart,
  unit,
  bars,
  plates,
  isFirst,
  isLast,
  onChange,
  onRemove,
  onMove,
  onToggleSuperset,
}: {
  workoutExercise: WorkoutExercise
  exercise: Exercise | undefined
  workoutStart: number
  unit: WeightUnit
  bars: Bar[]
  plates: Plate[]
  isFirst: boolean
  isLast: boolean
  onChange: (updated: WorkoutExercise) => void
  onRemove: () => void
  onMove: (direction: -1 | 1) => void
  onToggleSuperset: () => void
}) {
  const { data: lastPerf } = useLastPerformance(workoutExercise.exerciseId, workoutStart)

  const lastSummary = useMemo(() => {
    if (!lastPerf || lastPerf.sets.length === 0) return null
    const working = lastPerf.sets.filter((s) => s.setType !== 'warmup')
    const sets = working.length > 0 ? working : lastPerf.sets
    const first = sets[0]!
    const uniform = sets.every((s) => s.weightKg === first.weightKg && s.reps === first.reps)
    const date = new Date(lastPerf.startTime).toLocaleDateString()
    if (uniform && first.weightKg != null && first.reps != null) {
      return `Last: ${sets.length}×${first.reps} @ ${formatWeight(first.weightKg, unit)} ${unit} (${date})`
    }
    const parts = sets
      .map((s) =>
        s.weightKg != null && s.reps != null
          ? `${formatWeight(s.weightKg, unit)}×${s.reps}`
          : null,
      )
      .filter(Boolean)
    return parts.length > 0 ? `Last: ${parts.join(', ')} ${unit} (${date})` : null
  }, [lastPerf, unit])

  const plateHint = useMemo(() => {
    if (exercise?.equipment !== 'barbell') return null
    const defaultBar = bars.find((b) => b.isDefault) ?? bars[0]
    if (!defaultBar || plates.length === 0) return null
    const heaviest = Math.max(
      0,
      ...workoutExercise.sets.filter((s) => s.setType !== 'warmup').map((s) => s.weightKg ?? 0),
    )
    if (heaviest <= 0) return null
    const load = closestLoad(heaviest, defaultBar, plates)
    if (load.perSide.length === 0) return `${defaultBar.name}: empty bar`
    const perSide = load.perSide.map((p) => (p.count > 1 ? `${p.weight}×${p.count}` : `${p.weight}`)).join(' + ')
    return `Plates per side (${defaultBar.name}): ${perSide}`
  }, [exercise, bars, plates, workoutExercise.sets])

  const ghostSets = lastPerf?.sets.filter((s) => s.setType !== 'warmup') ?? []

  const updateSet = (setId: string, patch: Partial<WorkoutSet>) => {
    onChange({
      ...workoutExercise,
      sets: workoutExercise.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
    })
  }

  return (
    <div className={`exercise-card${workoutExercise.supersetGroupId ? ' superset' : ''}`}>
      <div className="exercise-header">
        <span className="exercise-name">{exercise?.name ?? 'Unknown exercise'}</span>
        {workoutExercise.supersetGroupId && <span className="superset-tag">superset</span>}
        {workoutExercise.sets[0]?.targetWeightKg != null && (
          <span className="ghost-hint" style={{ color: 'var(--accent)' }}>
            Target: {workoutExercise.sets.length}×{workoutExercise.sets[0].targetReps ?? '?'} @{' '}
            {formatWeight(workoutExercise.sets[0].targetWeightKg, unit)} {unit}
          </span>
        )}
        {lastSummary && <span className="ghost-hint">{lastSummary}</span>}
        <span style={{ flex: 1 }} />
        <button className="btn ghost small" disabled={isFirst} onClick={() => onMove(-1)} title="Move up">
          ↑
        </button>
        <button className="btn ghost small" disabled={isLast} onClick={() => onMove(1)} title="Move down">
          ↓
        </button>
        <button
          className="btn ghost small"
          disabled={isFirst}
          onClick={onToggleSuperset}
          title="Superset with previous exercise"
        >
          ⧉
        </button>
        <button className="btn ghost small" onClick={onRemove} title="Remove exercise">
          ✕
        </button>
      </div>
      <table className="sets-table">
        <thead>
          <tr>
            <th></th>
            <th>Type</th>
            <th>Weight ({unit})</th>
            <th>Reps</th>
            <th>RPE</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {workoutExercise.sets.map((set, i) => (
            <SetRowView
              key={set.id}
              set={set}
              index={i}
              unit={unit}
              ghost={ghostSets[i]}
              onChange={(patch) => updateSet(set.id, patch)}
              onRemove={() =>
                onChange({
                  ...workoutExercise,
                  sets: workoutExercise.sets.filter((s) => s.id !== set.id),
                })
              }
            />
          ))}
        </tbody>
      </table>
      <div style={{ marginTop: 8 }}>
        <button
          className="btn small"
          onClick={() =>
            onChange({
              ...workoutExercise,
              sets: [...workoutExercise.sets, createSet(workoutExercise.sets.at(-1))],
            })
          }
        >
          + Add set
        </button>
      </div>
      {plateHint && <div className="plate-hint">{plateHint}</div>}
    </div>
  )
}

export function WorkoutEditorView({
  workoutId,
  onBack,
}: {
  workoutId: string | null
  onBack: () => void
}) {
  const isNew = workoutId === null
  const { data: loaded } = useWorkout(workoutId)

  if (!isNew && !loaded) return <div className="empty-state">Loading…</div>
  return <WorkoutEditor initial={loaded ?? null} isNew={isNew} onBack={onBack} />
}

function WorkoutEditor({
  initial,
  isNew,
  onBack,
}: {
  initial: Workout | null
  isNew: boolean
  onBack: () => void
}) {
  const api = useApi()
  const { data: exercises } = useExercises()
  const { data: settings } = useSettings()
  const { data: bars } = useBars()
  const { data: plates } = usePlates()
  const saveWorkout = useSaveWorkout()

  const [draft, setDraft] = useState<Workout>(() => initial ?? createEmptyWorkout())
  const [dirty, setDirty] = useState(isNew)
  const [pickerOpen, setPickerOpen] = useState(false)

  const unit = settings?.displayUnit ?? 'lb'
  const exerciseById = useMemo(
    () => new Map((exercises ?? []).map((e) => [e.id, e])),
    [exercises],
  )

  const update = (patch: Partial<Workout>) => {
    setDraft({ ...draft, ...patch })
    setDirty(true)
  }

  const updateExercise = (updated: WorkoutExercise) => {
    update({
      exercises: draft.exercises.map((we) => (we.id === updated.id ? updated : we)),
    })
  }

  const moveExercise = (weId: string, direction: -1 | 1) => {
    const list = [...draft.exercises]
    const index = list.findIndex((we) => we.id === weId)
    const target = index + direction
    if (index < 0 || target < 0 || target >= list.length) return
    const [item] = list.splice(index, 1)
    list.splice(target, 0, item!)
    update({ exercises: list.map((we, i) => ({ ...we, orderIndex: i })) })
  }

  const toggleSuperset = (weId: string) => {
    const list = draft.exercises
    const index = list.findIndex((we) => we.id === weId)
    if (index <= 0) return
    const current = list[index]!
    const previous = list[index - 1]!
    if (current.supersetGroupId && current.supersetGroupId === previous.supersetGroupId) {
      updateExercise({ ...current, supersetGroupId: null })
    } else {
      const groupId = previous.supersetGroupId ?? newId()
      update({
        exercises: list.map((we, i) => {
          if (i === index - 1) return { ...we, supersetGroupId: groupId }
          if (i === index) return { ...we, supersetGroupId: groupId }
          return we
        }),
      })
    }
  }

  const save = () => {
    saveWorkout.mutate(draft, { onSuccess: () => setDirty(false) })
  }

  return (
    <div>
      <div className="page-header">
        <button className="btn ghost" onClick={onBack}>
          ← Back
        </button>
        <h1>{isNew ? 'New Workout' : 'Edit Workout'}</h1>
        <span className="spacer" />
        {dirty ? (
          <span className="dirty-indicator">Unsaved changes</span>
        ) : (
          !isNew && <span className="save-indicator">Saved</span>
        )}
        <button className="btn primary" onClick={save} disabled={saveWorkout.isPending || !dirty}>
          {saveWorkout.isPending ? 'Saving…' : 'Save workout'}
        </button>
      </div>

      <div className="form-row">
        <label className="field">
          Date &amp; time
          <input
            type="datetime-local"
            value={toDatetimeLocal(draft.startTime)}
            onChange={(e) => e.target.value && update({ startTime: fromDatetimeLocal(e.target.value) })}
          />
        </label>
        <label className="field">
          Name
          <input
            placeholder="e.g. Push day"
            value={draft.name ?? ''}
            onChange={(e) => update({ name: e.target.value || null })}
          />
        </label>
        <label className="field" style={{ flex: 1 }}>
          Notes
          <input
            placeholder="Optional notes"
            value={draft.notes ?? ''}
            onChange={(e) => update({ notes: e.target.value || null })}
          />
        </label>
      </div>

      {draft.exercises.map((we, i) => (
        <ExerciseCard
          key={we.id}
          workoutExercise={we}
          exercise={exerciseById.get(we.exerciseId)}
          workoutStart={draft.startTime}
          unit={unit}
          bars={bars ?? []}
          plates={plates ?? []}
          isFirst={i === 0}
          isLast={i === draft.exercises.length - 1}
          onChange={updateExercise}
          onRemove={() =>
            update({
              exercises: draft.exercises
                .filter((x) => x.id !== we.id)
                .map((x, idx) => ({ ...x, orderIndex: idx })),
            })
          }
          onMove={(direction) => moveExercise(we.id, direction)}
          onToggleSuperset={() => toggleSuperset(we.id)}
        />
      ))}

      <button className="btn" onClick={() => setPickerOpen(true)}>
        + Add exercise
      </button>

      {pickerOpen && (
        <ExercisePicker
          onClose={() => setPickerOpen(false)}
          onPick={(exercise) => {
            setPickerOpen(false)
            const workoutExercise = createWorkoutExercise(exercise.id, draft.exercises.length)
            update({ exercises: [...draft.exercises, workoutExercise] })
            // Pre-fill targets from the progression engine, if it has one.
            void api.recommendations
              .forExercise(exercise.id)
              .then((rec) => {
                if (!rec?.prescription) return
                const { sets, repsMax, weightKg } = rec.prescription
                setDraft((current) => ({
                  ...current,
                  exercises: current.exercises.map((we) =>
                    we.id === workoutExercise.id
                      ? {
                          ...we,
                          sets: Array.from({ length: sets }, (_, i) => ({
                            ...(we.sets[i] ?? createSet()),
                            targetWeightKg: weightKg,
                            targetReps: repsMax,
                          })),
                        }
                      : we,
                  ),
                }))
              })
              .catch(() => undefined)
          }}
        />
      )}
    </div>
  )
}
