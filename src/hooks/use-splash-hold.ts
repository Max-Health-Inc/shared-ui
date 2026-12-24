import * as React from "react"

export type SplashHoldFn = (quiet: boolean) => () => void

export const SplashHoldContext = React.createContext<SplashHoldFn | null>(null)

export interface SplashHoldOptions {
  /** Keeps the splash from lifting for good without putting it up, e.g. while a prerendered page stays on screen. */
  quiet?: boolean
}

/** Keeps the app splash up while `active`, when an `AppSplashGate` is still showing it; a no-op otherwise. */
export function useSplashHold(active: boolean, { quiet = false }: SplashHoldOptions = {}): void {
  const hold = React.useContext(SplashHoldContext)
  React.useLayoutEffect(() => (active && hold ? hold(quiet) : undefined), [active, hold, quiet])
}
