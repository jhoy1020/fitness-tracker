import { useState } from 'react'
import { fromKg, toKg, type WeightUnit } from '@fitness/core'

/**
 * Weight field that edits in the display unit but commits kg. Local string
 * state while typing; parse + convert on blur/Enter.
 */
export function WeightInput({
  valueKg,
  unit,
  placeholder,
  onCommit,
}: {
  valueKg: number | null
  unit: WeightUnit
  placeholder?: string
  onCommit: (kg: number | null) => void
}) {
  const display = valueKg === null ? '' : String(Number(fromKg(valueKg, unit).toFixed(2)))
  const [text, setText] = useState(display)
  const [editing, setEditing] = useState(false)

  const commit = () => {
    setEditing(false)
    const trimmed = text.trim()
    if (trimmed === '') {
      onCommit(null)
      return
    }
    const parsed = Number(trimmed)
    if (Number.isFinite(parsed) && parsed >= 0) {
      onCommit(toKg(parsed, unit))
    } else {
      setText(display) // revert bad input
    }
  }

  return (
    <input
      inputMode="decimal"
      value={editing ? text : display}
      placeholder={placeholder}
      onFocus={() => {
        setText(display)
        setEditing(true)
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}

/** Integer field (reps, RPE) with the same commit-on-blur behavior. */
export function NumberInput({
  value,
  placeholder,
  step,
  className,
  onCommit,
}: {
  value: number | null
  placeholder?: string
  step?: number
  className?: string
  onCommit: (value: number | null) => void
}) {
  const display = value === null ? '' : String(value)
  const [text, setText] = useState(display)
  const [editing, setEditing] = useState(false)

  const commit = () => {
    setEditing(false)
    const trimmed = text.trim()
    if (trimmed === '') {
      onCommit(null)
      return
    }
    const parsed = Number(trimmed)
    if (Number.isFinite(parsed) && parsed >= 0) {
      onCommit(step === 1 ? Math.round(parsed) : parsed)
    } else {
      setText(display)
    }
  }

  return (
    <input
      inputMode="numeric"
      className={className}
      value={editing ? text : display}
      placeholder={placeholder}
      onFocus={() => {
        setText(display)
        setEditing(true)
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}
