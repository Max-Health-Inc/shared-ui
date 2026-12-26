import { claimWhenSignedIn, type SessionProbe, type SilentSignIn } from "../lib/silent-sign-in"
import { configuredSessionProbe } from "../lib/smart-app-config"
import { useTabReturn } from "./use-tab-return"

const SIGNED_IN_CHECK_MS = 5_000

export interface SilentSignInOnReturnOptions {
  /** The app is showing its signed-out page. */
  signedOut: boolean
  /** Starts the silent sign-in, which leaves the page. */
  leave: () => void
  /** Defaults to the one `VITE_SESSION_PROBE_URL` configured; without one nothing is retried. */
  probe?: SessionProbe | undefined
}

/** Signs a visitor in who signed in elsewhere meanwhile, when they come back to this tab. */
export function useSilentSignInOnReturn(
  attempt: SilentSignIn,
  { signedOut, leave, probe = configuredSessionProbe() }: SilentSignInOnReturnOptions,
): void {
  useTabReturn(() => {
    if (!probe) return
    void claimWhenSignedIn(attempt, () => probe().catch(() => false)).then((claimed) => { if (claimed) leave() })
  }, { active: signedOut && probe !== undefined, everyMs: SIGNED_IN_CHECK_MS })
}
