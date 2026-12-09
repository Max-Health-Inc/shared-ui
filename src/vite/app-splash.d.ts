import type { ComponentType } from "react"
import type { Plugin } from "vite"

export interface AppSplashOptions {
  /** The app's icon: a component such as a lucide icon, or ready SVG markup. */
  icon: ComponentType<{ "aria-hidden"?: "true" }> | string
  /** Announced to screen readers while the app loads. */
  label?: string
  /** The element the app mounts into; the splash leaves once it has content. */
  rootId?: string
}

/** Floats the app's icon in `index.html` until the app first draws into its root element. */
export declare function appSplashPlugin(options: AppSplashOptions): Plugin
