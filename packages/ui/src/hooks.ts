import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AppSettings,
  Bar,
  ExercisePatch,
  NewExercise,
  NewGoal,
  Plate,
  Workout,
} from '@fitness/core'
import { useApi } from './api-context.js'

/** Everything derived from workout data; invalidated together after writes. */
function invalidateDerived(qc: ReturnType<typeof useQueryClient>): void {
  void qc.invalidateQueries({ queryKey: ['workouts'] })
  void qc.invalidateQueries({ queryKey: ['records'] })
  void qc.invalidateQueries({ queryKey: ['lastPerformance'] })
  void qc.invalidateQueries({ queryKey: ['analytics'] })
  void qc.invalidateQueries({ queryKey: ['goals'] })
  void qc.invalidateQueries({ queryKey: ['recommendations'] })
}

/** Current time as state, refreshed on an interval (render-pure). */
export function useNow(refreshMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), refreshMs)
    return () => clearInterval(id)
  }, [refreshMs])
  return now
}

export function useExercises() {
  const api = useApi()
  return useQuery({ queryKey: ['exercises'], queryFn: () => api.exercises.list() })
}

export function useCreateExercise() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NewExercise) => api.exercises.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exercises'] }),
  })
}

export function useUpdateExercise() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ExercisePatch }) =>
      api.exercises.update(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exercises'] }),
  })
}

export function useWorkouts() {
  const api = useApi()
  return useQuery({ queryKey: ['workouts'], queryFn: () => api.workouts.list() })
}

export function useWorkout(id: string | null) {
  const api = useApi()
  return useQuery({
    queryKey: ['workouts', id],
    queryFn: () => api.workouts.get(id!),
    enabled: id !== null,
  })
}

export function useSaveWorkout() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (workout: Workout) => api.workouts.save(workout),
    onSuccess: (saved) => {
      invalidateDerived(qc)
      qc.setQueryData(['workouts', saved.id], saved)
    },
  })
}

export function useDeleteWorkout() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.workouts.delete(id),
    onSuccess: () => invalidateDerived(qc),
  })
}

export function useExerciseSeries(exerciseId: string | null) {
  const api = useApi()
  return useQuery({
    queryKey: ['analytics', 'series', exerciseId],
    queryFn: () => api.analytics.exerciseSeries(exerciseId!),
    enabled: exerciseId !== null,
  })
}

export function usePrEvents(exerciseId: string | null) {
  const api = useApi()
  return useQuery({
    queryKey: ['analytics', 'prs', exerciseId],
    queryFn: () => api.analytics.prEvents(exerciseId!),
    enabled: exerciseId !== null,
  })
}

export function useRecentPrs(limit: number) {
  const api = useApi()
  return useQuery({
    queryKey: ['analytics', 'recentPrs', limit],
    queryFn: () => api.analytics.recentPrs(limit),
  })
}

export function useWeeklyVolume(exerciseId: string | null) {
  const api = useApi()
  return useQuery({
    queryKey: ['analytics', 'weeklyVolume', exerciseId],
    queryFn: () => api.analytics.weeklyVolume(exerciseId),
  })
}

export function useCalendar() {
  const api = useApi()
  return useQuery({
    queryKey: ['analytics', 'calendar'],
    queryFn: () => api.analytics.calendar(),
  })
}

export function useExerciseRecords(exerciseId: string | null) {
  const api = useApi()
  return useQuery({
    queryKey: ['records', exerciseId],
    queryFn: () => api.exercises.records(exerciseId!),
    enabled: exerciseId !== null,
  })
}

export function useExerciseRecommendation(exerciseId: string | null) {
  const api = useApi()
  return useQuery({
    queryKey: ['recommendations', 'forExercise', exerciseId],
    queryFn: () => api.recommendations.forExercise(exerciseId!),
    enabled: exerciseId !== null,
  })
}

export function useGoals() {
  const api = useApi()
  return useQuery({ queryKey: ['goals'], queryFn: () => api.goals.list() })
}

export function useCreateGoal() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NewGoal) => api.goals.create(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['goals'] })
      // A rep-scheme goal reprograms the progression engine.
      void qc.invalidateQueries({ queryKey: ['recommendations'] })
    },
  })
}

export function useDeleteGoal() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.goals.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  })
}

export function useLastPerformance(exerciseId: string, beforeStartTime: number) {
  const api = useApi()
  return useQuery({
    queryKey: ['lastPerformance', exerciseId, beforeStartTime],
    queryFn: () => api.workouts.lastPerformance(exerciseId, beforeStartTime),
  })
}

export function useUnresolvedGroups() {
  const api = useApi()
  return useQuery({
    queryKey: ['imports', 'unresolved'],
    queryFn: () => api.imports.unresolvedGroups(),
  })
}

export function useMissingWeights() {
  const api = useApi()
  return useQuery({
    queryKey: ['imports', 'missingWeights'],
    queryFn: () => api.imports.missingWeights(),
  })
}

export function useAssignMapping() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      category: string | null
      name: string | null
      exerciseId: string
      remapPast: boolean
    }) => api.imports.assignMapping(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['imports'] })
      qc.invalidateQueries({ queryKey: ['workouts'] })
      qc.invalidateQueries({ queryKey: ['records'] })
    },
  })
}

export function useSettings() {
  const api = useApi()
  return useQuery({ queryKey: ['settings'], queryFn: () => api.settings.get() })
}

export function useUpdateSettings() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<AppSettings>) => api.settings.update(patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  })
}

export function useBars() {
  const api = useApi()
  return useQuery({ queryKey: ['bars'], queryFn: () => api.settings.listBars() })
}

export function useSaveBars() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (bars: Bar[]) => api.settings.saveBars(bars),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bars'] }),
  })
}

export function usePlates() {
  const api = useApi()
  return useQuery({ queryKey: ['plates'], queryFn: () => api.settings.listPlates() })
}

export function useSavePlates() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (plates: Plate[]) => api.settings.savePlates(plates),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plates'] }),
  })
}
