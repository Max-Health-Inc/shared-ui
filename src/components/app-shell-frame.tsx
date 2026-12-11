import type { ReactNode } from "react"
import { AppHeader, type AppHeaderProps } from "./app-header"

export interface AppShellFrameProps {
  header: AppHeaderProps
  /** Width of the main column. Default: "max-w-5xl" */
  maxWidth?: string
  children: ReactNode
  /** Rendered after the main column, such as a dialog over the app. */
  after?: ReactNode
}

/**
 * The header and main column of a SMART app. SmartAppShell renders its states inside it, and a build
 * step that prerenders a signed-out page uses it so the markup matches what the app draws.
 */
export function AppShellFrame({ header, maxWidth = "max-w-5xl", children, after }: AppShellFrameProps) {
  return (
    // min-h-dvh: 100vh ignores retracting browser UI. data-slot is what scenes.css keys on.
    <div data-slot="app-shell" className="flex flex-col h-full min-h-dvh bg-background">
      <AppHeader {...header} />
      <main className={`${maxWidth} mx-auto px-safe-4 pt-6 pb-safe-6 flex-1 overflow-y-auto w-full`}>{children}</main>
      {after}
    </div>
  )
}
