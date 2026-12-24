import * as React from "react"

export type SplashHoldFn = () => () => void

export const SplashHoldContext = React.createContext<SplashHoldFn | null>(null)

/** Keeps the app splash up while `active`, when an `AppSplashGate` is still showing it; a no-op otherwise. */
export function useSplashHold(active: boolean): void {
  const hold = React.useContext(SplashHoldContext)
  React.useLayoutEffect(() => (active && hold ? hold() : undefined), [active, hold])
}
