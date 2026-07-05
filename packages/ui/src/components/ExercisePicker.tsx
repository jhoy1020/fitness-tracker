import { useMemo, useState } from 'react'
import { UNMAPPED_EXERCISE_ID, type Exercise } from '@fitness/core'
import { useExercises } from '../hooks.js'

export function ExercisePicker({
  onPick,
  onClose,
}: {
  onPick: (exercise: Exercise) => void
  onClose: () => void
}) {
  const { data: exercises } = useExercises()
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const all = (exercises ?? []).filter((e) => e.id !== UNMAPPED_EXERCISE_ID)
    const q = search.trim().toLowerCase()
    if (!q) return all
    return all.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.keywords.some((k) => k.includes(q)) ||
        e.primaryMuscles.some((m) => m.replaceAll('_', ' ').includes(q)),
    )
  }, [exercises, search])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <input
            autoFocus
            placeholder="Search exercises…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              if (e.key === 'Enter' && filtered.length > 0) onPick(filtered[0]!)
            }}
          />
        </div>
        <div className="modal-body">
          {filtered.map((exercise) => (
            <button key={exercise.id} className="picker-item" onClick={() => onPick(exercise)}>
              <span>{exercise.name}</span>
              <span className="eq">{exercise.equipment}</span>
            </button>
          ))}
          {filtered.length === 0 && <div className="empty-state">No matching exercises</div>}
        </div>
      </div>
    </div>
  )
}
