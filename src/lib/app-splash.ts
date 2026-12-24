export const APP_SPLASH_ID = "app-splash"
export const APP_SPLASH_FADE_MS = 250
export const APP_SPLASH_CLASS = "app-splash"
export const APP_SPLASH_FLOAT = "app-splash-float"

export const APP_SPLASH_STYLE = `.${APP_SPLASH_CLASS}{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;pointer-events:none;color:var(--foreground,currentColor);transition:opacity ${String(APP_SPLASH_FADE_MS)}ms ease-out}
.${APP_SPLASH_CLASS}[data-backdrop]{background:var(--background,Canvas);pointer-events:auto}
.${APP_SPLASH_CLASS}[data-leaving]{opacity:0;pointer-events:none}
.${APP_SPLASH_CLASS}>svg{width:4rem;height:4rem;opacity:.9;animation:${APP_SPLASH_FLOAT} 2.4s ease-in-out infinite alternate}
@keyframes ${APP_SPLASH_FLOAT}{from{transform:translateY(5px)}to{transform:translateY(-7px)}}
@media (prefers-reduced-motion:reduce){.${APP_SPLASH_CLASS}>svg{animation:none}}`

/** Pins the float to the document timeline, so every splash on the page bobs in step and a hand-off never jumps. */
export function alignSplashFloat(splash: Element | null, animationName: string): void {
  if (!splash || typeof splash.getAnimations !== "function") return
  for (const animation of splash.getAnimations({ subtree: true })) {
    if (animation instanceof CSSAnimation && animation.animationName === animationName) animation.startTime = 0
  }
}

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
