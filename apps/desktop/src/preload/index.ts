import { contextBridge, ipcRenderer } from 'electron'

/**
 * Minimal, generic bridge: the renderer builds a typed AppApi client on top of
 * this single invoke function (see @fitness/core createApiClient).
 */
contextBridge.exposeInMainWorld('fitnessIpc', {
  invoke: (method: string, args: unknown[]): Promise<unknown> =>
    ipcRenderer.invoke(`api:${method}`, args),
})
