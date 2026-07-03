import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AppSettings,
  Bar,
  ExercisePatch,
  NewExercise,
  Plate,
  Workout,
} from '@fitness/core'
import { useApi } from './api-context.js'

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
      qc.invalidateQueries({ queryKey: ['workouts'] })
      qc.invalidateQueries({ queryKey: ['records'] })
      qc.invalidateQueries({ queryKey: ['lastPerformance'] })
      qc.setQueryData(['workouts', saved.id], saved)
    },
  })
}

export function useDeleteWorkout() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.workouts.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workouts'] })
      qc.invalidateQueries({ queryKey: ['records'] })
      qc.invalidateQueries({ queryKey: ['lastPerformance'] })
    },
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
