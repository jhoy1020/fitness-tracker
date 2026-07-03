import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// Workspace packages ship TypeScript source, so they must be bundled (not
// externalized) for the compiled main/preload output to run.
const workspacePackages = ['@fitness/core', '@fitness/db', '@fitness/garmin', '@fitness/ui']

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: workspacePackages })],
  },
  preload: {
    plugins: [externalizeDepsPlugin({ exclude: workspacePackages })],
  },
  renderer: {
    plugins: [react()],
  },
})
