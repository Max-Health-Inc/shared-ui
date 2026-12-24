import { StrictMode, type ReactNode } from "react"
import { createRoot, hydrateRoot, type Root } from "react-dom/client"
import { ErrorBoundary } from "../components/error-boundary"
import { TooltipProvider } from "../components/tooltip"
import { installStaleChunkReload } from "./stale-chunk-reload"

export interface MountAppOptions {
  /** Id of the element the app renders into. Default: "root" */
  rootId?: string
  /** Tooltip open delay in ms, passed to TooltipProvider. */
  tooltipDelay?: number
  /** Hydrate the prerendered markup in the root instead of replacing it; the first render must match the server's. */
  hydrate?: boolean
}

/** Whether the root element already holds prerendered markup. */
export function hasPrerender(rootId = "root"): boolean {
  return document.getElementById(rootId)?.firstElementChild != null
}

/** Renders an app into its root element inside StrictMode, an ErrorBoundary and a TooltipProvider; reloads once onto a new deploy. */
export function mountApp(app: ReactNode, { rootId = "root", tooltipDelay, hydrate = false }: MountAppOptions = {}): Root {
  const element = document.getElementById(rootId)
  if (!element) throw new Error(`index.html has no #${rootId}`)
  installStaleChunkReload()
  const tree = (
    <StrictMode>
      <ErrorBoundary>
        <TooltipProvider delayDuration={tooltipDelay}>{app}</TooltipProvider>
      </ErrorBoundary>
    </StrictMode>
  )
  if (hydrate && element.firstElementChild) return hydrateRoot(element, tree)
  const root = createRoot(element)
  root.render(tree)
  return root
}
