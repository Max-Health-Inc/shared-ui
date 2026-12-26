/** One silent (OIDC `prompt=none`) sign-in attempt per browser session, so a refusal never loops. */
export interface SilentSignIn {
  attempted: () => boolean
  /** True, once, when an attempt may start now. */
  claim: () => boolean
  /** Stay signed out for the rest of this session, e.g. after the user signed out. */
  suppress: () => void
  /** A live session re-arms the attempt for when it later ends. */
  rearm: () => void
}

/** Whether the identity provider holds a session worth a silent sign-in; rejects when it cannot say. */
export type SessionProbe = () => Promise<boolean>

const PROBE_TIMEOUT_MS = 3_000

/**
 * Asks `url` with the browser's credentials and reads `{ active }`. Only an explicit `false` says
 * there is no session: anything else, an error included, leaves the silent attempt to find out.
 */
export function probeSession(url: string, fetchFn: typeof fetch = fetch): SessionProbe {
  return async () => {
    const res = await fetchFn(url, { credentials: "include", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
    if (!res.ok) return true
    const body: unknown = await res.json()
    return !(typeof body === "object" && body !== null && "active" in body && body.active === false)
  }
}

/** Without session storage every attempt counts as made, so nothing can loop. */
export function silentSignIn(key: string): SilentSignIn {
  const attempted = (): boolean => {
    try {
      return sessionStorage.getItem(key) !== null
    } catch {
      return true
    }
  }
  const write = (on: boolean): void => {
    try {
      if (on) sessionStorage.setItem(key, "1")
      else sessionStorage.removeItem(key)
    } catch {
      return
    }
  }
  return {
    attempted,
    claim: () => {
      if (attempted()) return false
      write(true)
      return true
    },
    suppress: () => { write(true) },
    rearm: () => { write(false) },
  }
}

/**
 * Claims the attempt once `probe` finds a session, so it is not spent before the user has signed in
 * anywhere. Without a probe, or when it cannot answer, the attempt itself finds out.
 */
export async function claimWhenSignedIn(attempt: SilentSignIn, probe: SessionProbe | undefined): Promise<boolean> {
  if (attempt.attempted()) return false
  const active = probe ? await probe().catch(() => true) : true
  return active && attempt.claim()
}
