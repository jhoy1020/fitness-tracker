import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { ImportPreviewItem, ImportResult, UnresolvedGroup } from '@fitness/core'
import { useApi } from '../api-context.js'
import { useAssignMapping, useMissingWeights, useUnresolvedGroups } from '../hooks.js'
import { ExercisePicker } from '../components/ExercisePicker.js'

const STATUS_LABEL: Record<ImportPreviewItem['status'], string> = {
  new: 'New',
  duplicate: 'Duplicate',
  'possible-duplicate': 'Possible duplicate',
}

const STATUS_COLOR: Record<ImportPreviewItem['status'], string> = {
  new: 'var(--success)',
  duplicate: 'var(--muted)',
  'possible-duplicate': 'var(--warn)',
}

function describeGroup(group: { category: string | null; name: string | null }): string {
  const category = group.category ?? 'UNKNOWN'
  return group.name ? `${category} / ${group.name}` : `${category} (category only)`
}

export function ImportView({ onOpenWorkout }: { onOpenWorkout: (id: string) => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const { data: unresolved } = useUnresolvedGroups()
  const { data: missingWeights } = useMissingWeights()
  const assignMapping = useAssignMapping()

  const [paths, setPaths] = useState<string[]>([])
  const [preview, setPreview] = useState<ImportPreviewItem[] | null>(null)
  const [parseErrors, setParseErrors] = useState<Array<{ file: string; message: string }>>([])
  const [includePossible, setIncludePossible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [mappingTarget, setMappingTarget] = useState<UnresolvedGroup | null>(null)
  const [remapPast, setRemapPast] = useState(true)

  const chooseFiles = async () => {
    setBusy(true)
    setResult(null)
    try {
      const picked = await api.imports.pickFiles()
      if (picked.length === 0) return
      setPaths(picked)
      const previewResult = await api.imports.preview(picked)
      setPreview(previewResult.items)
      setParseErrors(previewResult.errors)
    } finally {
      setBusy(false)
    }
  }

  const commit = async () => {
    setBusy(true)
    try {
      const commitResult = await api.imports.commit(paths, includePossible)
      setResult(commitResult)
      setPreview(null)
      setPaths([])
      void qc.invalidateQueries({ queryKey: ['workouts'] })
      void qc.invalidateQueries({ queryKey: ['records'] })
      void qc.invalidateQueries({ queryKey: ['imports'] })
      void qc.invalidateQueries({ queryKey: ['lastPerformance'] })
      void qc.invalidateQueries({ queryKey: ['analytics'] })
      void qc.invalidateQueries({ queryKey: ['goals'] })
      void qc.invalidateQueries({ queryKey: ['recommendations'] })
    } finally {
      setBusy(false)
    }
  }

  const newCount = preview?.filter((i) => i.status === 'new').length ?? 0
  const possibleCount = preview?.filter((i) => i.status === 'possible-duplicate').length ?? 0

  return (
    <div>
      <div className="page-header">
        <h1>Import from Garmin</h1>
        <span className="spacer" />
        <button className="btn primary" onClick={chooseFiles} disabled={busy}>
          {busy ? 'Working…' : 'Choose FIT / export zip…'}
        </button>
      </div>

      <p style={{ color: 'var(--muted)', marginTop: 0 }}>
        Export a single activity from Garmin Connect (gear icon → Export Original) or request your
        full account data export, then drop the .fit / .zip files here.
      </p>

      {result && (
        <div className="card" style={{ borderColor: 'var(--success)' }}>
          Imported <strong>{result.imported}</strong> workout{result.imported === 1 ? '' : 's'}
          {result.skippedDuplicates > 0 && <>, skipped {result.skippedDuplicates} duplicate(s)</>}
          {result.unresolvedExercises > 0 && (
            <>
              . <strong>{result.unresolvedExercises}</strong> exercise block(s) need mapping below.
            </>
          )}
        </div>
      )}

      {parseErrors.length > 0 && (
        <div className="card" style={{ borderColor: 'var(--danger)' }}>
          {parseErrors.map((error, i) => (
            <div key={i}>
              <strong>{error.file}</strong>: {error.message}
            </div>
          ))}
        </div>
      )}

      {preview && (
        <div className="card">
          <div className="section-title" style={{ marginTop: 0 }}>
            Preview — {preview.length} strength workout{preview.length === 1 ? '' : 's'} found
          </div>
          {preview.length === 0 && (
            <div className="empty-state">
              No strength workouts in the selected files. (Non-strength activities are skipped.)
            </div>
          )}
          {preview.length > 0 && (
            <>
              <table className="plain-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Name</th>
                    <th>Exercises</th>
                    <th>Sets</th>
                    <th>Status</th>
                    <th>Unmapped</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((item, i) => (
                    <tr key={i}>
                      <td>{new Date(item.startTime).toLocaleString()}</td>
                      <td>{item.name ?? '—'}</td>
                      <td>{item.exerciseCount}</td>
                      <td>{item.setCount}</td>
                      <td>
                        <span style={{ color: STATUS_COLOR[item.status] }} title={item.statusReason ?? ''}>
                          {STATUS_LABEL[item.status]}
                        </span>
                      </td>
                      <td>
                        {item.unresolved.length > 0
                          ? item.unresolved.map(describeGroup).join('; ')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12 }}>
                {possibleCount > 0 && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={includePossible}
                      onChange={(e) => setIncludePossible(e.target.checked)}
                    />
                    Also import {possibleCount} possible duplicate{possibleCount === 1 ? '' : 's'}
                  </label>
                )}
                <span className="spacer" style={{ flex: 1 }} />
                <button
                  className="btn primary"
                  disabled={busy || (newCount === 0 && !(includePossible && possibleCount > 0))}
                  onClick={commit}
                >
                  Import {newCount + (includePossible ? possibleCount : 0)} workout(s)
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="section-title">Unmapped Garmin exercises</div>
      {(unresolved ?? []).length === 0 && (
        <p style={{ color: 'var(--muted)' }}>
          Nothing to map. Imported exercises that Garmin couldn't identify will appear here.
        </p>
      )}
      {(unresolved ?? []).length > 0 && (
        <div className="card">
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <input
              type="checkbox"
              checked={remapPast}
              onChange={(e) => setRemapPast(e.target.checked)}
            />
            Also re-map past occurrences when assigning
          </label>
          <table className="plain-table">
            <thead>
              <tr>
                <th>Garmin exercise</th>
                <th>Occurrences</th>
                <th>Sets</th>
                <th>Last seen</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(unresolved ?? []).map((group, i) => (
                <tr key={i}>
                  <td>{describeGroup(group)}</td>
                  <td>{group.occurrenceCount}</td>
                  <td>{group.setCount}</td>
                  <td>{new Date(group.lastSeen).toLocaleDateString()}</td>
                  <td>
                    <button className="btn small" onClick={() => setMappingTarget(group)}>
                      Assign…
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="section-title">Sets missing weight</div>
      {(missingWeights ?? []).length === 0 && (
        <p style={{ color: 'var(--muted)' }}>
          None. Garmin only records weight when you enter it on the watch — imported sets without a
          weight show up here so you can backfill them.
        </p>
      )}
      {(missingWeights ?? []).map((workout) => (
        <div
          key={workout.workoutId}
          className="list-row"
          onClick={() => onOpenWorkout(workout.workoutId)}
        >
          <div>
            <div className="title">
              {workout.name ?? new Date(workout.startTime).toLocaleDateString()}
            </div>
            <div className="meta">{new Date(workout.startTime).toLocaleString()}</div>
          </div>
          <span className="grow" />
          <span className="chip" style={{ color: 'var(--warn)' }}>
            {workout.setsMissingWeight} set{workout.setsMissingWeight === 1 ? '' : 's'} missing weight
          </span>
        </div>
      ))}

      {mappingTarget && (
        <ExercisePicker
          onClose={() => setMappingTarget(null)}
          onPick={(exercise) => {
            assignMapping.mutate({
              category: mappingTarget.category,
              name: mappingTarget.name,
              exerciseId: exercise.id,
              remapPast,
            })
            setMappingTarget(null)
          }}
        />
      )}
    </div>
  )
}
