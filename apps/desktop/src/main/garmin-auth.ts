import { BrowserWindow, session, type Session } from 'electron'

/**
 * Garmin authentication for the desktop shell.
 *
 * Since March 2026 Garmin blocks headless/scripted logins at the Cloudflare
 * layer, but a real Chromium browser still works — which is exactly what we
 * have. The user logs in inside a dedicated BrowserWindow (MFA and CAPTCHA
 * work naturally; we never see the password). The SSO cookies persist in
 * their own partition (encrypted at rest by Chromium/DPAPI), and we exchange
 * them for a short-lived OAuth bearer the same way the Garmin Connect web app
 * does. When the cookies eventually expire (~months), the user just logs in
 * again.
 */

const PARTITION = 'persist:garmin'
const SIGNIN_URL = 'https://sso.garmin.com/portal/sso/en-US/sign-in?clientId=GarminConnect&service=https://connect.garmin.com/modern/'
const MODERN_URL_PREFIX = 'https://connect.garmin.com/modern'
const EXCHANGE_URL = 'https://connect.garmin.com/modern/di-oauth/exchange'
/** Refresh the bearer this long before it expires. */
const EXPIRY_MARGIN_MS = 60_000

export class GarminAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GarminAuthError'
  }
}

interface CachedToken {
  accessToken: string
  expiresAt: number
}

function decodeJwtExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number }
    return typeof json.exp === 'number' ? json.exp * 1000 : null
  } catch {
    return null
  }
}

export class GarminSession {
  private cached: CachedToken | null = null

  private get browserSession(): Session {
    return session.fromPartition(PARTITION)
  }

  /**
   * Exchanges the partition's SSO cookies for an OAuth bearer (what the
   * Connect web app itself does). Returns null when there is no valid login.
   */
  private async exchange(): Promise<CachedToken | null> {
    for (const method of ['POST', 'GET'] as const) {
      try {
        const response = await this.browserSession.fetch(EXCHANGE_URL, {
          method,
          headers: {
            Accept: 'application/json, text/plain, */*',
            Referer: 'https://connect.garmin.com/modern/',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
          },
        })
        if (!response.ok) continue
        const body = (await response.json()) as { access_token?: string; expires_in?: number }
        if (!body.access_token) continue
        const expiresAt =
          decodeJwtExpiry(body.access_token) ??
          Date.now() + (body.expires_in ?? 1800) * 1000
        return { accessToken: body.access_token, expiresAt }
      } catch {
        // Network error or non-JSON response — try the next method.
      }
    }
    return null
  }

  async isConnected(): Promise<boolean> {
    if (this.cached && this.cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return true
    const token = await this.exchange()
    if (token) this.cached = token
    return token !== null
  }

  /** Valid bearer for connectapi.garmin.com; throws when not logged in. */
  async getAccessToken(): Promise<string> {
    if (this.cached && this.cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
      return this.cached.accessToken
    }
    const token = await this.exchange()
    if (!token) {
      throw new GarminAuthError('Not signed in to Garmin Connect — connect again from the Import page.')
    }
    this.cached = token
    return token.accessToken
  }

  /**
   * Opens the Garmin login page in a real browser window and resolves once
   * the user lands on connect.garmin.com/modern (login complete) or closes
   * the window.
   */
  async connectInteractive(): Promise<boolean> {
    if (await this.isConnected()) return true

    await new Promise<void>((resolve) => {
      const win = new BrowserWindow({
        width: 520,
        height: 720,
        title: 'Sign in to Garmin Connect',
        autoHideMenuBar: true,
        webPreferences: {
          partition: PARTITION,
          nodeIntegration: false,
          contextIsolation: true,
        },
      })

      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        if (!win.isDestroyed()) win.close()
        resolve()
      }

      const checkUrl = (url: string) => {
        if (url.startsWith(MODERN_URL_PREFIX)) finish()
      }
      win.webContents.on('did-navigate', (_event, url) => checkUrl(url))
      win.webContents.on('did-navigate-in-page', (_event, url) => checkUrl(url))
      win.on('closed', () => {
        settled = true
        resolve()
      })

      void win.loadURL(SIGNIN_URL)
    })

    this.cached = null
    return this.isConnected()
  }

  async disconnect(): Promise<void> {
    this.cached = null
    await this.browserSession.clearStorageData()
  }
}
