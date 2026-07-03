import { createContext, useContext, type ReactNode } from 'react'
import type { AppApi } from '@fitness/core'

const ApiContext = createContext<AppApi | null>(null)

export function ApiProvider({ api, children }: { api: AppApi; children: ReactNode }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>
}

export function useApi(): AppApi {
  const api = useContext(ApiContext)
  if (!api) {
    throw new Error('useApi must be used inside <ApiProvider>')
  }
  return api
}
