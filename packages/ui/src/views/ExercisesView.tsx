import { useMemo, useState } from 'react'
import type { EquipmentType, MuscleGroup, NewExercise } from '@fitness/core'
import { useCreateExercise, useExercises } from '../hooks.js'

const EQUIPMENT: EquipmentType[] = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
]

const MUSCLES: MuscleGroup[] = [
  'chest',
  'lats',
  'upper_back',
  'lower_back',
  'traps',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'abs',
  'obliques',
  'full_body',
]

function label(muscle: string): string {
  return muscle.replaceAll('_', ' ')
}

export function ExercisesView() {
  const { data: exercises } = useExercises()
  const createExercise = useCreateExercise()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<NewExercise>({
    name: '',
    equipment: 'barbell',
    primaryMuscles: [],
    secondaryMuscles: [],
    isBodyweight: false,
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = exercises ?? []
    if (!q) return all
    return all.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.keywords.some((k) => k.includes(q)) ||
        e.primaryMuscles.some((m) => m.includes(q)),
    )
  }, [exercises, search])

  const submit = () => {
    if (!form.name.trim() || form.primaryMuscles.length === 0) return
    createExercise.mutate(form, {
      onSuccess: () => {
        setCreating(false)
        setForm({
          name: '',
          equipment: 'barbell',
          primaryMuscles: [],
          secondaryMuscles: [],
          isBodyweight: false,
        })
      },
    })
  }

  return (
    <div>
      <div className="page-header">
        <h1>Exercises</h1>
        <span className="spacer" />
        <input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn primary" onClick={() => setCreating(!creating)}>
          + New exercise
        </button>
      </div>

      {creating && (
        <div className="card">
          <div className="form-row">
            <label className="field">
              Name
              <input
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Cable Pullover"
              />
            </label>
            <label className="field">
              Equipment
              <select
                value={form.equipment}
                onChange={(e) => setForm({ ...form, equipment: e.target.value as EquipmentType })}
              >
                {EQUIPMENT.map((eq) => (
                  <option key={eq} value={eq}>
                    {eq}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={form.isBodyweight}
                onChange={(e) => setForm({ ...form, isBodyweight: e.target.checked })}
              />
              Bodyweight
            </label>
          </div>
          <div className="form-row">
            <label className="field" style={{ width: '100%' }}>
              Primary muscles
              <div>
                {MUSCLES.map((muscle) => {
                  const active = form.primaryMuscles.includes(muscle)
                  return (
                    <button
                      key={muscle}
                      className="btn small"
                      style={{
                        marginRight: 6,
                        marginBottom: 6,
                        borderColor: active ? 'var(--accent)' : undefined,
                        color: active ? 'var(--accent)' : undefined,
                      }}
                      onClick={() =>
                        setForm({
                          ...form,
                          primaryMuscles: active
                            ? form.primaryMuscles.filter((m) => m !== muscle)
                            : [...form.primaryMuscles, muscle],
                        })
                      }
                    >
                      {label(muscle)}
                    </button>
                  )
                })}
              </div>
            </label>
          </div>
          <button
            className="btn primary"
            onClick={submit}
            disabled={!form.name.trim() || form.primaryMuscles.length === 0 || createExercise.isPending}
          >
            Create exercise
          </button>
        </div>
      )}

      {filtered.map((exercise) => (
        <div key={exercise.id} className="list-row" style={{ cursor: 'default' }}>
          <div>
            <div className="title">
              {exercise.name}
              {exercise.isCustom && (
                <span className="chip" style={{ marginLeft: 8 }}>
                  custom
                </span>
              )}
            </div>
            <div className="meta">
              {exercise.equipment} · {exercise.primaryMuscles.map(label).join(', ')}
            </div>
          </div>
        </div>
      ))}
      {filtered.length === 0 && <div className="empty-state">No matching exercises</div>}
    </div>
  )
}
