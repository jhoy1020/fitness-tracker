import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { openDatabase, type AppDatabase } from '@fitness/db'
import { createAppApi, registerAppApi } from './api.js'
import { GarminSession } from './garmin-auth.js'

// Stable userData dir regardless of dev/prod product naming.
app.setName('FitnessTracker')

let db: AppDatabase | null = null

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    show: false,
    backgroundColor: '#111418',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      // ESM preload scripts require the sandbox to be off; context isolation
      // still keeps Node out of the renderer.
      sandbox: false,
    },
  })

  win.on('ready-to-show', () => win.show())

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  db = openDatabase(join(app.getPath('userData'), 'fitness.db'))
  registerAppApi(createAppApi(db, new GarminSession()))
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  db?.close()
  if (process.platform !== 'darwin') app.quit()
})
