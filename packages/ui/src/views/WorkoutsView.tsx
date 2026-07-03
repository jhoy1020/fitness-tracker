import { formatWeight, type WeightUnit } from '@fitness/core'
import { useDeleteWorkout, useSettings, useWorkouts } from '../hooks.js'

const SOURCE_LABELS: Record<string, string> = {
  manual: 'Manual',
  'fit-file': 'FIT import',
  'garmin-export': 'Garmin export',
  'garmin-sync': 'Garmin sync',
}

export function WorkoutsView({
  onOpen,
  onNew,
}: {
  onOpen: (id: string) => void
  onNew: () => void
}) {
  const { data: workouts, isPending } = useWorkouts()
  const { data: settings } = useSettings()
  const deleteWorkout = useDeleteWorkout()
  const unit: WeightUnit = settings?.displayUnit ?? 'lb'

  return (
    <div>
      <div className="page-header">
        <h1>Workouts</h1>
        <span className="spacer" />
        <button className="btn primary" onClick={onNew}>
          + New workout
        </button>
      </div>

      {isPending && <div className="empty-state">Loading…</div>}
      {!isPending && (workouts ?? []).length === 0 && (
        <div className="empty-state">
          No workouts yet. Log one manually or import from Garmin.
        </div>
      )}

      {(workouts ?? []).map((workout) => {
        const date = new Date(workout.startTime)
        return (
          <div key={workout.id} className="list-row" onClick={() => onOpen(workout.id)}>
            <div>
              <div className="title">
                {workout.name ?? date.toLocaleDateString(undefined, { weekday: 'long' })}
              </div>
              <div className="meta">
                {date.toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </div>
            </div>
            <span className="grow" />
            <span className="meta">
              {workout.exerciseCount} exercises · {workout.setCount} sets
              {workout.totalVolumeKg > 0 &&
                ` · ${formatWeight(workout.totalVolumeKg, unit, 0)} ${unit} volume`}
            </span>
            <span className="chip">{SOURCE_LABELS[workout.source] ?? workout.source}</span>
            <button
              className="btn ghost small"
              title="Delete workout"
              onClick={(e) => {
                e.stopPropagation()
                if (window.confirm('Delete this workout? This cannot be undone.')) {
                  deleteWorkout.mutate(workout.id)
                }
              }}
            >
              ✕
            </button>
          </div>
        )
      })}
    </div>
  )
}
