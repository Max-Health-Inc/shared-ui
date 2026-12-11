import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { installStaleChunkReload, STALE_CHUNK_RELOAD_KEY } from "./stale-chunk-reload"

function memoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, value) },
    removeItem: (key) => { store.delete(key) },
    clear: () => { store.clear() },
    key: (index) => [...store.keys()][index] ?? null,
    get length() { return store.size },
  }
}

describe("installStaleChunkReload", () => {
  let reloads = 0
  let clock = 1_000_000
  let storage = memoryStorage()
  const target = new EventTarget()
  let uninstall: () => void = () => {}

  beforeEach(() => {
    reloads = 0
    clock = 1_000_000
    storage = memoryStorage()
    uninstall = installStaleChunkReload({ target, reload: () => { reloads += 1 }, storage, now: () => clock })
  })

  afterEach(() => {
    uninstall()
  })

  const preloadError = (): Event => {
    const event = new Event("vite:preloadError", { cancelable: true })
    target.dispatchEvent(event)
    return event
  }

  it("reloads onto the new build when a chunk from the old one is gone, and handles the error", () => {
    expect(preloadError().defaultPrevented).toBe(true)
    expect(reloads).toBe(1)
    expect(storage.getItem(STALE_CHUNK_RELOAD_KEY)).toBe(String(clock))
  })

  it("lets the error through instead of looping when the chunk is still missing right after a reload", () => {
    preloadError()
    clock += 5_000
    expect(preloadError().defaultPrevented).toBe(false)
    expect(reloads).toBe(1)
  })

  it("reloads again once the cooldown has passed", () => {
    preloadError()
    clock += 60_000
    preloadError()
    expect(reloads).toBe(2)
  })
})
