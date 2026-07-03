import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AppApi } from '@fitness/core'
import { ApiProvider } from './api-context.js'
import { DashboardView } from './views/DashboardView.js'
import { NextWorkoutView } from './views/NextWorkoutView.js'
import { ProgressView } from './views/ProgressView.js'
import { WorkoutsView } from './views/WorkoutsView.js'
import { WorkoutEditorView } from './views/WorkoutEditorView.js'
import { ExercisesView } from './views/ExercisesView.js'
import { ImportView } from './views/ImportView.js'
import { SettingsView } from './views/SettingsView.js'
import './styles.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
})

type Route =
  | { view: 'dashboard' }
  | { view: 'next-workout' }
  | { view: 'progress' }
  | { view: 'workouts' }
  | { view: 'workout-editor'; workoutId: string | null }
  | { view: 'exercises' }
  | { view: 'import' }
  | { view: 'settings' }

const NAV: Array<{ view: Route['view']; label: string; icon: string }> = [
  { view: 'dashboard', label: 'Dashboard', icon: '▦' },
  { view: 'next-workout', label: 'Next Workout', icon: '▶' },
  { view: 'progress', label: 'Progress', icon: '📈' },
  { view: 'workouts', label: 'Workouts', icon: '🏋' },
  { view: 'exercises', label: 'Exercises', icon: '📋' },
  { view: 'import', label: 'Import', icon: '⤓' },
  { view: 'settings', label: 'Settings', icon: '⚙' },
]

function Shell() {
  const [route, setRoute] = useState<Route>({ view: 'dashboard' })

  return (
    <div className="app-shell">
      <nav className="sidebar">
        <div className="brand">Fitness Tracker</div>
        {NAV.map((item) => (
          <button
            key={item.view}
            className={`nav-item${
              route.view === item.view ||
              (item.view === 'workouts' && route.view === 'workout-editor')
                ? ' active'
                : ''
            }`}
            onClick={() => setRoute({ view: item.view } as Route)}
          >
            <span>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>
      <main className="main">
        {route.view === 'dashboard' && (
          <DashboardView onGoToProgress={() => setRoute({ view: 'progress' })} />
        )}
        {route.view === 'next-workout' && <NextWorkoutView />}
        {route.view === 'progress' && <ProgressView />}
        {route.view === 'workouts' && (
          <WorkoutsView
            onOpen={(workoutId) => setRoute({ view: 'workout-editor', workoutId })}
            onNew={() => setRoute({ view: 'workout-editor', workoutId: null })}
          />
        )}
        {route.view === 'workout-editor' && (
          <WorkoutEditorView
            key={route.workoutId ?? 'new'}
            workoutId={route.workoutId}
            onBack={() => setRoute({ view: 'workouts' })}
          />
        )}
        {route.view === 'exercises' && <ExercisesView />}
        {route.view === 'import' && (
          <ImportView onOpenWorkout={(workoutId) => setRoute({ view: 'workout-editor', workoutId })} />
        )}
        {route.view === 'settings' && <SettingsView />}
      </main>
    </div>
  )
}

export function App({ api }: { api: AppApi }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider api={api}>
        <Shell />
      </ApiProvider>
    </QueryClientProvider>
  )
}
