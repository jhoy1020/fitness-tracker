import { ipcMain } from 'electron'
import { listApiMethods, type AppApi } from '@fitness/core'

/** Builds the desktop implementation of the AppApi contract. */
export function createAppApi(): AppApi {
  return {
    system: {
      ping: async () => 'pong',
    },
  }
}

/** Exposes every AppApi method as an ipcMain handle channel (`api:ns.method`). */
export function registerAppApi(api: AppApi): void {
  for (const [method, handler] of listApiMethods(api)) {
    ipcMain.handle(`api:${method}`, (_event, args: unknown[]) => handler(...args))
  }
}
