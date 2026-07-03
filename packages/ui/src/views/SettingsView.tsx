import { useState } from 'react'
import { newId, type Bar, type Plate, type WeightUnit } from '@fitness/core'
import {
  useBars,
  usePlates,
  useSaveBars,
  useSavePlates,
  useSettings,
  useUpdateSettings,
} from '../hooks.js'

export function SettingsView() {
  const { data: bars } = useBars()
  const { data: plates } = usePlates()

  if (!bars || !plates) return <div className="empty-state">Loading…</div>
  return <SettingsEditor initialBars={bars} initialPlates={plates} />
}

function SettingsEditor({
  initialBars,
  initialPlates,
}: {
  initialBars: Bar[]
  initialPlates: Plate[]
}) {
  const { data: settings } = useSettings()
  const updateSettings = useUpdateSettings()
  const saveBars = useSaveBars()
  const savePlates = useSavePlates()

  const [barDraft, setBarDraft] = useState<Bar[]>(initialBars)
  const [plateDraft, setPlateDraft] = useState<Plate[]>(initialPlates)

  return (
    <div>
      <div className="page-header">
        <h1>Settings</h1>
      </div>

      <div className="card">
        <div className="section-title" style={{ marginTop: 0 }}>
          Display unit
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {(['lb', 'kg'] as WeightUnit[]).map((unit) => (
            <label key={unit} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="radio"
                name="unit"
                checked={settings?.displayUnit === unit}
                onChange={() => updateSettings.mutate({ displayUnit: unit })}
              />
              {unit === 'lb' ? 'Pounds (lb)' : 'Kilograms (kg)'}
            </label>
          ))}
        </div>
        <p className="meta" style={{ color: 'var(--muted)', marginBottom: 0 }}>
          Weights are always stored in kilograms internally; this only changes what you see and type.
        </p>
      </div>

      <div className="card">
        <div className="section-title" style={{ marginTop: 0 }}>
          Bars
        </div>
        <table className="plain-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Weight</th>
              <th>Unit</th>
              <th>Default</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {barDraft.map((bar, i) => (
              <tr key={bar.id}>
                <td>
                  <input
                    value={bar.name}
                    onChange={(e) =>
                      setBarDraft(barDraft.map((b, j) => (j === i ? { ...b, name: e.target.value } : b)))
                    }
                  />
                </td>
                <td>
                  <input
                    style={{ width: 80 }}
                    inputMode="decimal"
                    value={bar.weight}
                    onChange={(e) =>
                      setBarDraft(
                        barDraft.map((b, j) =>
                          j === i ? { ...b, weight: Number(e.target.value) || 0 } : b,
                        ),
                      )
                    }
                  />
                </td>
                <td>
                  <select
                    value={bar.unit}
                    onChange={(e) =>
                      setBarDraft(
                        barDraft.map((b, j) =>
                          j === i ? { ...b, unit: e.target.value as WeightUnit } : b,
                        ),
                      )
                    }
                  >
                    <option value="lb">lb</option>
                    <option value="kg">kg</option>
                  </select>
                </td>
                <td>
                  <input
                    type="radio"
                    name="defaultBar"
                    checked={bar.isDefault}
                    onChange={() =>
                      setBarDraft(barDraft.map((b, j) => ({ ...b, isDefault: j === i })))
                    }
                  />
                </td>
                <td>
                  <button
                    className="btn ghost small"
                    onClick={() => setBarDraft(barDraft.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button
            className="btn small"
            onClick={() =>
              setBarDraft([
                ...barDraft,
                { id: newId(), name: 'New bar', weight: 45, unit: 'lb', isDefault: barDraft.length === 0 },
              ])
            }
          >
            + Add bar
          </button>
          <button
            className="btn primary small"
            disabled={saveBars.isPending}
            onClick={() => saveBars.mutate(barDraft)}
          >
            Save bars
          </button>
        </div>
      </div>

      <div className="card">
        <div className="section-title" style={{ marginTop: 0 }}>
          Plate inventory (pairs)
        </div>
        <table className="plain-table">
          <thead>
            <tr>
              <th>Weight</th>
              <th>Unit</th>
              <th>Pairs</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {plateDraft.map((plate, i) => (
              <tr key={plate.id}>
                <td>
                  <input
                    style={{ width: 80 }}
                    inputMode="decimal"
                    value={plate.weight}
                    onChange={(e) =>
                      setPlateDraft(
                        plateDraft.map((p, j) =>
                          j === i ? { ...p, weight: Number(e.target.value) || 0 } : p,
                        ),
                      )
                    }
                  />
                </td>
                <td>
                  <select
                    value={plate.unit}
                    onChange={(e) =>
                      setPlateDraft(
                        plateDraft.map((p, j) =>
                          j === i ? { ...p, unit: e.target.value as WeightUnit } : p,
                        ),
                      )
                    }
                  >
                    <option value="lb">lb</option>
                    <option value="kg">kg</option>
                  </select>
                </td>
                <td>
                  <input
                    style={{ width: 60 }}
                    inputMode="numeric"
                    value={plate.pairCount}
                    onChange={(e) =>
                      setPlateDraft(
                        plateDraft.map((p, j) =>
                          j === i ? { ...p, pairCount: Math.max(0, Math.round(Number(e.target.value) || 0)) } : p,
                        ),
                      )
                    }
                  />
                </td>
                <td>
                  <button
                    className="btn ghost small"
                    onClick={() => setPlateDraft(plateDraft.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button
            className="btn small"
            onClick={() =>
              setPlateDraft([...plateDraft, { id: newId(), weight: 45, unit: 'lb', pairCount: 2 }])
            }
          >
            + Add plate
          </button>
          <button
            className="btn primary small"
            disabled={savePlates.isPending}
            onClick={() => savePlates.mutate(plateDraft)}
          >
            Save plates
          </button>
        </div>
      </div>
    </div>
  )
}
