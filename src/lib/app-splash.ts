export const APP_SPLASH_ID = "app-splash"
export const APP_SPLASH_FADE_MS = 250

/** Fades the splash out once the app has drawn into its root, or at once if there is no root to watch. */
export function dismissSplashWhenRootPaints(splashId: string, rootId: string, fadeMs = APP_SPLASH_FADE_MS): void {
  const splash = document.getElementById(splashId)
  const root = document.getElementById(rootId)
  if (!splash) return
  if (!root) {
    splash.remove()
    return
  }
  const leave = () => {
    if (!root.firstElementChild) return false
    splash.dataset.leaving = ""
    setTimeout(() => { splash.remove() }, fadeMs)
    return true
  }
  if (leave()) return
  const observer = new MutationObserver(() => {
    if (leave()) observer.disconnect()
  })
  observer.observe(root, { childList: true })
}

/** Runs the app's entry module once the browser has painted, so the splash shows before the bundle evaluates. */
export function bootAfterFirstPaint(src: string): void {
  const boot = () => {
    void import(/* @vite-ignore */ src)
  }
  if (document.visibilityState === "hidden") {
    boot()
    return
  }
  requestAnimationFrame(() => setTimeout(boot))
}
