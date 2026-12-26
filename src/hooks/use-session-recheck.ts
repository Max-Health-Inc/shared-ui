import { useTabReturn } from "./use-tab-return"

const SESSION_RECHECK_MS = 60_000

/** The part of a SMART auth object a session re-check needs. */
export interface RecheckableAuth {
  refreshAccessToken(): Promise<unknown>
  clearToken(): void
}

/**
 * While `active`, asks the provider whether the session still stands each time the tab is shown or
 * focused again, at most once a minute, by a refresh. A sign-out in another app ends the session
 * while this tab's access token lives on; a refused refresh clears the token and calls `onEnded`.
 */
export function useSessionRecheck(auth: RecheckableAuth, { active, onEnded }: { active: boolean; onEnded: () => void }): void {
  useTabReturn(() => {
    void auth.refreshAccessToken().then((refreshed) => {
      if (refreshed) return
      auth.clearToken()
      onEnded()
    }, () => undefined)
  }, { active, everyMs: SESSION_RECHECK_MS })
}
