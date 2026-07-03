export {}

declare global {
  interface Window {
    fitnessIpc: {
      invoke(method: string, args: unknown[]): Promise<unknown>
    }
  }
}
