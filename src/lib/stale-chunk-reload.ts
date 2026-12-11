import { browserStorage, readBrowserStorage } from "./browser-storage"

export const STALE_CHUNK_RELOAD_KEY = "shared-ui:stale-chunk-reload"
const COOLDOWN_MS = 30_000

export interface StaleChunkReloadOptions {
  target?: EventTarget
  reload?: () => void
  storage?: Storage | null
  now?: () => number
}

/**
 * A page opened before a deploy asks for chunk hashes that are gone; reload onto the new build once.
 * Within the cooldown the error goes on to the ErrorBoundary instead of reloading in a loop.
 */
export function installStaleChunkReload({
  target = window,
  reload = () => { window.location.reload() },
  storage = browserStorage(),
  now = Date.now,
}: StaleChunkReloadOptions = {}): () => void {
  const onPreloadError = (event: Event) => {
    const last = Number(readBrowserStorage(STALE_CHUNK_RELOAD_KEY, storage) ?? 0)
    if (now() - last < COOLDOWN_MS) return
    try {
      storage?.setItem(STALE_CHUNK_RELOAD_KEY, String(now()))
    } catch {
      return
    }
    event.preventDefault()
    reload()
  }
  target.addEventListener("vite:preloadError", onPreloadError)
  return () => { target.removeEventListener("vite:preloadError", onPreloadError) }
}
