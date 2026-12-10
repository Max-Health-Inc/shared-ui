import { deepLinkOf, type AuthorizeOptions, type SmartAuthLike } from "../hooks/use-smart-auth"

/** The backend-for-frontend's routes, e.g. mcp-host-auth's `SMART_BFF_PATHS`. */
export interface BffSessionPaths {
  logout: string
  session: string
}

/** What the backend-for-frontend tells the page of its session; it never hands over a token. */
export interface BffSessionToken {
  patient?: string
  fhirUser?: string
  scope?: string
  id_token?: string
}

export interface BffSessionAuthOptions {
  paths: BffSessionPaths
  /** The sign-in link returning to `next`; `silent` asks for `prompt=none`. */
  loginHref: (next: string, silent: boolean) => string
  fetchFn?: typeof fetch
  navigate?: (url: string) => void
  /** Sign-out is a same-origin POST the browser follows to the IdP. */
  submitLogout?: (path: string) => void
}

/** A `SmartAuthLike` for an app whose server holds the tokens (RFC 10017 §6.1): the page only learns who is signed in. */
export interface BffSessionAuth extends SmartAuthLike {
  /** Reads the session from the backend-for-frontend; await it before the app renders. */
  load(): Promise<BffSessionToken | null>
  getToken(): BffSessionToken | null
}

const text = (value: unknown): string | undefined => (typeof value === "string" && value ? value : undefined)

function viewOf(body: unknown): BffSessionToken | null {
  if (typeof body !== "object" || body === null || !("signedIn" in body) || body.signedIn !== true) return null
  const fields = {
    patient: "patient" in body ? text(body.patient) : undefined,
    fhirUser: "fhirUser" in body ? text(body.fhirUser) : undefined,
    scope: "scope" in body ? text(body.scope) : undefined,
    id_token: "id_token" in body ? text(body.id_token) : undefined,
  }
  const view: BffSessionToken = {}
  for (const key of ["patient", "fhirUser", "scope", "id_token"] as const) {
    const field = fields[key]
    if (field !== undefined) view[key] = field
  }
  return view
}

function postForm(path: string): void {
  const form = document.createElement("form")
  form.method = "POST"
  form.action = path
  document.body.appendChild(form)
  form.submit()
}

export function createBffSessionAuth({
  paths,
  loginHref,
  fetchFn = (input, init) => fetch(input, init),
  navigate = (url) => { window.location.assign(url) },
  submitLogout = postForm,
}: BffSessionAuthOptions): BffSessionAuth {
  let session: BffSessionToken | null = null

  async function load(): Promise<BffSessionToken | null> {
    const response = await fetchFn(paths.session, { credentials: "same-origin", headers: { Accept: "application/json" } })
    session = response.ok ? viewOf(await response.json()) : null
    return session
  }

  return {
    load,
    getToken: () => session,
    isAuthenticated: () => session !== null,
    isTokenExpired: () => false,
    refreshAccessToken: () => load(),
    handleCallback: () => Promise.resolve(session),
    clearToken: () => { session = null },
    authorize: (options?: AuthorizeOptions) => {
      navigate(loginHref(deepLinkOf(window.location), options?.prompt === "none"))
      return Promise.resolve()
    },
    logout: () => {
      session = null
      submitLogout(paths.logout)
    },
  }
}
