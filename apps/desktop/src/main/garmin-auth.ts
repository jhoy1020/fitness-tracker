import { BrowserWindow, session, type Session } from 'electron'

/**
 * Garmin authentication for the desktop shell — in-page request design.
 *
 * The Garmin Connect web app (2026) makes no bearer-token API calls; its XHRs
 * hit a same-origin proxy `connect.garmin.com/gc-api/<service>/…` authenticated
 * by session cookies. A backend request is rejected because it lacks the
 * same-origin browser context, so we run API calls INSIDE the logged-in page
 * via `fetch('/gc-api/…')`, which authenticates exactly like the web app does.
 *
 * Persistence: Garmin's `GARMIN-SSO` login cookie is a *session* cookie, which
 * Electron drops on restart — that's what forced re-login (and MFA) every
 * launch. After a successful sign-in we convert the session cookies to
 * persistent ones (explicit expiry) so the login survives restarts; the user
 * signs in once until Garmin actually expires the session.
 */

const PARTITION = 'persist:garmin'
const MODERN_URL = 'https://connect.garmin.com/modern/'
const SIGNIN_URL = 'https://connect.garmin.com/signin'
/** Authenticated endpoint (observed in the live web app) used as a probe. */
const PROBE_PATH = '/activitylist-service/activities/v2/newsfeed/status'
const LOGIN_POLL_MS = 1500
const COOKIE_TTL_SECONDS = 30 * 24 * 60 * 60

/** A URL that belongs to the authenticated app (not the sign-in/SSO pages). */
function isAuthenticatedUrl(url: string): boolean {
  return (
    (url.startsWith('https://connect.garmin.com/modern') ||
      url.startsWith('https://connect.garmin.com/app')) &&
    !url.includes('/signin')
  )
}

export class GarminAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GarminAuthError'
  }
}

export interface ApiResponse {
  status: number
  ok: boolean
  contentType: string
  body: string
  finalUrl: string
  headers: Record<string, string>
}

export class GarminSession {
  private apiWindow: BrowserWindow | null = null
  private csrfToken: string | null = null
  private headerCaptureStarted = false

  private get browserSession(): Session {
    return session.fromPartition(PARTITION)
  }

  /**
   * Captures the `Connect-Csrf-Token` header the Garmin web app sends on its
   * own gc-api requests. Cloudflare + Garmin's gateway reject requests that
   * lack it (or that carry extra non-browser headers), so our in-page fetches
   * reuse this exact token and otherwise mimic the SPA's headers.
   */
  private startHeaderCapture(): void {
    if (this.headerCaptureStarted) return
    this.headerCaptureStarted = true
    this.browserSession.webRequest.onBeforeSendHeaders(
      { urls: ['https://connect.garmin.com/gc-api/*'] },
      (details, callback) => {
        for (const [name, value] of Object.entries(details.requestHeaders)) {
          if (name.toLowerCase() === 'connect-csrf-token' && typeof value === 'string') {
            if (value !== this.csrfToken) {
              this.csrfToken = value
              this.debug('captured Connect-Csrf-Token from the web app')
            }
          }
        }
        callback({ requestHeaders: details.requestHeaders })
      },
    )
  }

  private async waitForCsrf(timeoutMs = 8000): Promise<void> {
    const deadline = Date.now() + timeoutMs
    while (this.csrfToken === null && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200))
    }
  }

  private debug(message: string): void {
    console.log(`[garmin-auth] ${message}`)
  }

  userAgent(): string {
    return this.browserSession.getUserAgent()
  }

  /** Loads a URL in the given window and resolves with the settled final URL. */
  private navigate(win: BrowserWindow, url: string): Promise<string> {
    return new Promise((resolve) => {
      const done = () => resolve(win.isDestroyed() ? '' : win.webContents.getURL())
      win.webContents.once('did-stop-loading', done)
      win.webContents.once('did-fail-load', done)
      void win.loadURL(url)
    })
  }

  /**
   * Returns a hidden window sitting on the authenticated app page, or null if
   * the session isn't valid (Garmin redirected it to sign-in).
   */
  private async ensureAuthenticatedWindow(): Promise<BrowserWindow | null> {
    this.startHeaderCapture()
    if (!this.apiWindow || this.apiWindow.isDestroyed()) {
      this.apiWindow = new BrowserWindow({
        show: false,
        webPreferences: {
          partition: PARTITION,
          nodeIntegration: false,
          contextIsolation: true,
          backgroundThrottling: false,
        },
      })
    }
    const current = this.apiWindow.webContents.getURL()
    if (!isAuthenticatedUrl(current)) {
      const settled = await this.navigate(this.apiWindow, MODERN_URL)
      this.debug(`api window loaded → ${settled}`)
      if (!isAuthenticatedUrl(settled)) return null
    }
    // The app's own gc-api calls (fired on load) give us the CSRF token.
    await this.waitForCsrf()
    return this.apiWindow
  }

  /**
   * Runs `fetch('/gc-api' + path)` inside the authenticated page, sending the
   * same headers the Garmin web app itself sends (the CSRF token, plain
   * Accept). Chromium adds the Sec-Fetch / client-hint headers automatically
   * because the request originates from the page, so it is indistinguishable
   * from the SPA's own requests — which is what gets it past Cloudflare and
   * Garmin's gateway. Extra headers (DI-Backend, NK…) make Cloudflare 403 it.
   */
  private async runInPage(win: BrowserWindow, path: string): Promise<ApiResponse> {
    const headers: Record<string, string> = { Accept: '*/*' }
    if (this.csrfToken) headers['Connect-Csrf-Token'] = this.csrfToken
    const script = `
      (async () => {
        try {
          const res = await fetch(${JSON.stringify('/gc-api' + path)}, {
            method: 'GET',
            credentials: 'include',
            headers: ${JSON.stringify(headers)},
          })
          const hdrs = {}; res.headers.forEach((v, k) => { hdrs[k] = v })
          return { status: res.status, ok: res.ok, contentType: res.headers.get('content-type') || '', body: await res.text(), finalUrl: res.url, headers: hdrs }
        } catch (e) {
          return { status: 0, ok: false, contentType: '', body: String(e), finalUrl: '', headers: {} }
        }
      })()
    `
    return win.webContents.executeJavaScript(script, true) as Promise<ApiResponse>
  }

  /**
   * Raw gc-api GET run inside the authenticated page. Throws when the session
   * has expired (window redirects to sign-in); otherwise returns the raw
   * response for the caller to interpret.
   */
  async apiRequest(path: string): Promise<ApiResponse> {
    const win = await this.ensureAuthenticatedWindow()
    if (!win) throw new GarminAuthError('Garmin session expired — connect again from the Import page.')
    return this.runInPage(win, path)
  }

  async isConnected(): Promise<boolean> {
    const win = await this.ensureAuthenticatedWindow()
    if (!win) {
      this.debug('not connected (session redirects to sign-in)')
      return false
    }
    const res = await this.runInPage(win, PROBE_PATH)
    const connected = res.ok && res.contentType.includes('json')
    this.debug(`probe → ${res.status} → ${connected ? 'connected' : 'not connected'}`)
    return connected
  }

  /**
   * Converts Garmin's session cookies to persistent ones so the login
   * survives app restarts (otherwise GARMIN-SSO is dropped and the user must
   * re-authenticate — and re-MFA — every launch).
   */
  private async persistSessionCookies(): Promise<void> {
    const expirationDate = Math.floor(Date.now() / 1000) + COOKIE_TTL_SECONDS
    let converted = 0
    for (const cookie of await this.browserSession.cookies.get({})) {
      if (!cookie.session) continue // already persistent
      const host = cookie.domain?.replace(/^\./, '') ?? 'connect.garmin.com'
      const url = `${cookie.secure ? 'https' : 'http'}://${host}${cookie.path ?? '/'}`
      try {
        await this.browserSession.cookies.set({
          url,
          name: cookie.name,
          value: cookie.value,
          domain: cookie.domain,
          path: cookie.path,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          sameSite: cookie.sameSite,
          expirationDate,
        })
        converted++
      } catch {
        // Some cookies can't be re-set (e.g. __Host- prefixes); skip them.
      }
    }
    await this.browserSession.cookies.flushStore()
    this.debug(`persisted ${converted} session cookie(s) for reuse across restarts`)
  }

  /**
   * Opens the Garmin login page in a visible window. When it navigates to the
   * authenticated app, persists the session cookies and closes the window.
   */
  async connectInteractive(): Promise<boolean> {
    if (await this.isConnected()) return true

    await new Promise<void>((resolve) => {
      const win = new BrowserWindow({
        width: 520,
        height: 760,
        title: 'Sign in to Garmin Connect',
        autoHideMenuBar: true,
        webPreferences: { partition: PARTITION, nodeIntegration: false, contextIsolation: true },
      })

      let settled = false
      const finish = async (authenticated: boolean) => {
        if (settled) return
        settled = true
        clearInterval(poll)
        if (authenticated) await this.persistSessionCookies()
        if (!win.isDestroyed()) win.close()
        // Force the API window to reload with the new cookies next time.
        if (this.apiWindow && !this.apiWindow.isDestroyed()) this.apiWindow.destroy()
        this.apiWindow = null
        resolve()
      }

      const check = () => {
        if (settled || win.isDestroyed()) return
        if (isAuthenticatedUrl(win.webContents.getURL())) void finish(true)
      }
      const poll = setInterval(check, LOGIN_POLL_MS)
      win.webContents.on('did-navigate', check)
      win.webContents.on('did-navigate-in-page', check)
      win.on('closed', () => {
        if (!settled) {
          settled = true
          clearInterval(poll)
          resolve()
        }
      })
      void win.loadURL(SIGNIN_URL)
    })

    return this.isConnected()
  }

  async disconnect(): Promise<void> {
    if (this.apiWindow && !this.apiWindow.isDestroyed()) this.apiWindow.destroy()
    this.apiWindow = null
    await this.browserSession.clearStorageData()
  }
}
