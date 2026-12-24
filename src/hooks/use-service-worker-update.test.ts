/**
 * useServiceWorkerUpdate — focused behavioral tests.
 *
 * Service workers cannot be exercised in a unit harness, so we mock
 * `navigator.serviceWorker` with a controllable fake registration whose
 * `installing` worker we can drive through its `statechange` lifecycle. The
 * hook is rendered into a real React tree (react-dom/client over happy-dom) so
 * its effects, refs, and state transitions run exactly as in the browser.
 *
 * Covered:
 *   - An installed worker WITH a controller present flips `updateAvailable`.
 *   - `reload()` posts `{type:'SKIP_WAITING'}` to the waiting worker and
 *     reloads the page exactly once on the next `controllerchange`.
 *   - Disabled / unsupported environments are inert (register never called).
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { installDomGlobals } from "../testing/dom-globals"
import { createElement } from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { useServiceWorkerUpdate, type UseServiceWorkerUpdateReturn } from "./use-service-worker-update"

// Opt into React's act() environment so state updates flush synchronously and
// without "not configured to support act(...)" warnings.
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Listener = (ev?: unknown) => void

/** Minimal EventTarget-ish stub shared by the fake worker / registration. */
class FakeEmitter {
  private listeners = new Map<string, Set<Listener>>()
  addEventListener(type: string, fn: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn)
  }
  emit(type: string, ev?: unknown) {
    for (const fn of this.listeners.get(type) ?? []) fn(ev)
  }
}

class FakeWorker extends FakeEmitter {
  state = "installing"
  postMessage = mockFn()
}

class FakeRegistration extends FakeEmitter {
  installing: FakeWorker | null = null
  waiting: FakeWorker | null = null
  update = mockFn(() => Promise.resolve())
}

/** Tiny call-recording stub (bun's mock requires a module; this stays local). */
function mockFn<T extends (...args: never[]) => unknown>(impl?: T) {
  const calls: unknown[][] = []
  const fn = ((...args: unknown[]) => {
    calls.push(args)
    return impl?.(...(args as never[]))
  }) as T & { calls: unknown[][] }
  fn.calls = calls
  return fn
}

class FakeServiceWorkerContainer extends FakeEmitter {
  controller: object | null = null
  registration = new FakeRegistration()
  register = mockFn(() => Promise.resolve(this.registration))
}

let window: Window
let restoreDom: () => void
let container: FakeServiceWorkerContainer
let reloadCalls: number
let root: Root
let host: HTMLElement

/** Install a fresh global DOM + navigator.serviceWorker mock before each test. */
beforeEach(() => {
  window = new Window({ url: "https://app.test/" })
  restoreDom = installDomGlobals(window)

  container = new FakeServiceWorkerContainer()
  Object.defineProperty(window.navigator, "serviceWorker", {
    configurable: true,
    value: container,
  })

  reloadCalls = 0
  const page = window
  Object.defineProperty(page.location, "reload", {
    configurable: true,
    value: () => {
      if (page === window) reloadCalls++
    },
  })

  host = window.document.createElement("div")
  window.document.body.appendChild(host)
  root = createRoot(host as unknown as Element)
})

afterEach(() => {
  act(() => root.unmount())
  restoreDom()
})

/** Render the hook and expose its latest return value via a captured ref. */
function renderHook(opts?: Parameters<typeof useServiceWorkerUpdate>[0]) {
  const captured: { current: UseServiceWorkerUpdateReturn | null } = { current: null }
  function Harness() {
    captured.current = useServiceWorkerUpdate(opts)
    return null
  }
  act(() => {
    root.render(createElement(Harness))
  })
  return captured
}


async function settleLoadCheck() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

/** Render the hook with a controller present and drive one update to `installed`. */
async function flaggedUpdate(opts?: Parameters<typeof useServiceWorkerUpdate>[0]) {
  container.controller = {}
  const captured = renderHook(opts)
  await act(async () => {
    await settleLoadCheck()
  })
  const worker = new FakeWorker()
  container.registration.installing = worker
  act(() => container.registration.emit("updatefound"))
  act(() => {
    worker.state = "installed"
    worker.emit("statechange")
  })
  return { captured, worker }
}

describe("useServiceWorkerUpdate", () => {
  it("flags updateAvailable when a new worker installs with a controller present", async () => {
    container.controller = {} // a controller exists => this is an UPDATE
    const captured = renderHook()

    // Let the registration promise resolve and updatefound wire up.
    await act(async () => {
      await settleLoadCheck()
    })

    expect(container.register.calls.length).toBe(1)
    expect(captured.current?.updateAvailable).toBe(false)

    // A new worker begins installing, then finishes.
    const worker = new FakeWorker()
    container.registration.installing = worker
    act(() => {
      container.registration.emit("updatefound")
    })
    act(() => {
      worker.state = "installed"
      worker.emit("statechange")
    })

    expect(captured.current?.updateAvailable).toBe(true)
  })

  it("reload() posts SKIP_WAITING and reloads exactly once on controllerchange", async () => {
    container.controller = {}
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })

    const worker = new FakeWorker()
    container.registration.installing = worker
    act(() => container.registration.emit("updatefound"))
    act(() => {
      worker.state = "installed"
      worker.emit("statechange")
    })
    expect(captured.current?.updateAvailable).toBe(true)

    act(() => captured.current?.reload())
    expect(worker.postMessage.calls.length).toBe(1)
    expect(worker.postMessage.calls[0]?.[0]).toEqual({ type: "SKIP_WAITING" })

    // The new worker takes control twice; we must reload only once.
    act(() => container.emit("controllerchange"))
    act(() => container.emit("controllerchange"))
    expect(reloadCalls).toBe(1)
  })

  it("reports `reloading` between the click and the page actually reloading", async () => {
    // The gap is real: reload() only posts SKIP_WAITING, then waits for the new worker
    // to take control before calling location.reload(). The UI needs to show progress
    // for that window instead of leaving a "Reload" button that looks unclicked.
    container.controller = {}
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })

    const worker = new FakeWorker()
    container.registration.installing = worker
    act(() => container.registration.emit("updatefound"))
    act(() => {
      worker.state = "installed"
      worker.emit("statechange")
    })

    expect(captured.current?.reloading, "not reloading before the click").toBe(false)

    act(() => captured.current?.reload())
    expect(
      captured.current?.reloading,
      "reloading must be true while waiting for the worker to take control",
    ).toBe(true)
  })

  it("does not get stuck in `reloading` when there is no waiting worker", async () => {
    // reload() is a documented no-op with nothing waiting. It must not latch a
    // spinner that never resolves, because no controllerchange will ever arrive.
    container.controller = {}
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })

    act(() => captured.current?.reload())
    expect(captured.current?.reloading).toBe(false)
  })

  it("reloads straight away when another tab already activated the update", async () => {
    // A tab left open: the user accepted the update in another tab, whose worker claimed this
    // one too, so its controllerchange fired before anyone here was listening. Nothing is
    // waiting any more, and the only right move is to load the version that is now active.
    const { captured, worker } = await flaggedUpdate()
    worker.state = "activated"
    container.registration.waiting = null

    act(() => captured.current?.reload())
    expect(worker.postMessage.calls.length).toBe(0)
    expect(reloadCalls).toBe(1)
  })

  it("activates the registration's current waiting worker, not a stale one", async () => {
    // A second deploy while the page was open: the first new worker went redundant and a newer
    // one is waiting. Messaging the redundant one would do nothing, forever.
    const { captured, worker: stale } = await flaggedUpdate()
    stale.state = "redundant"
    const newer = new FakeWorker()
    newer.state = "installed"
    container.registration.waiting = newer

    act(() => captured.current?.reload())
    expect(stale.postMessage.calls.length).toBe(0)
    expect(newer.postMessage.calls[0]?.[0]).toEqual({ type: "SKIP_WAITING" })
  })

  it("reloads once the worker reports activated, even if controllerchange never arrives", async () => {
    const { captured, worker } = await flaggedUpdate()
    act(() => captured.current?.reload())
    act(() => {
      worker.state = "activated"
      worker.emit("statechange")
    })
    expect(reloadCalls).toBe(1)
  })

  it("falls back to reloading when nothing reports back, instead of spinning forever", async () => {
    const { captured } = await flaggedUpdate({ reloadTimeoutMs: 5 })
    act(() => captured.current?.reload())
    expect(reloadCalls).toBe(0)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(reloadCalls).toBe(1)
  })

  it("does not flag an update on first install (no controller)", async () => {
    container.controller = null // first install: nothing to update over
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })

    const worker = new FakeWorker()
    container.registration.installing = worker
    act(() => container.registration.emit("updatefound"))
    act(() => {
      worker.state = "installed"
      worker.emit("statechange")
    })

    expect(captured.current?.updateAvailable).toBe(false)
  })

  it("does not prompt when the first worker claims the page, but does for a later takeover", async () => {
    container.controller = null
    const captured = renderHook()
    await act(settleLoadCheck)

    container.controller = {}
    act(() => container.emit("controllerchange"))
    expect(captured.current!.updateAvailable).toBe(false)

    act(() => container.emit("controllerchange"))
    expect(captured.current!.updateAvailable).toBe(true)
  })

  it("is inert when disabled (never registers)", async () => {
    const captured = renderHook({ enabled: false })
    await act(async () => {
      await settleLoadCheck()
    })
    expect(container.register.calls.length).toBe(0)
    expect(captured.current?.updateAvailable).toBe(false)
  })

  it("dismiss() clears updateAvailable without reloading", async () => {
    container.controller = {}
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })
    const worker = new FakeWorker()
    container.registration.installing = worker
    act(() => container.registration.emit("updatefound"))
    act(() => {
      worker.state = "installed"
      worker.emit("statechange")
    })
    expect(captured.current?.updateAvailable).toBe(true)

    act(() => captured.current?.dismiss())
    expect(captured.current?.updateAvailable).toBe(false)
    expect(reloadCalls).toBe(0)
  })
  it("quietly activates a worker already waiting when the page loads, since the page runs that build", async () => {
    container.controller = {}
    const worker = new FakeWorker()
    worker.state = "installed"
    container.registration.waiting = worker
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })

    expect(worker.postMessage.calls[0]?.[0]).toEqual({ type: "SKIP_WAITING" })
    act(() => container.emit("controllerchange"))
    expect(captured.current?.updateAvailable).toBe(false)
    expect(reloadCalls).toBe(0)
  })

  it("quietly activates a worker found by the page's own load-time check", async () => {
    container.controller = {}
    const worker = new FakeWorker()
    container.registration.installing = worker
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })
    act(() => {
      worker.state = "installed"
      worker.emit("statechange")
    })

    expect(worker.postMessage.calls[0]?.[0]).toEqual({ type: "SKIP_WAITING" })
    expect(captured.current?.updateAvailable).toBe(false)
    expect(reloadCalls).toBe(0)
  })

  it("prompts a page left open when another tab activates a newer build, and reload() loads it", async () => {
    container.controller = {}
    const captured = renderHook()
    await act(async () => {
      await settleLoadCheck()
    })

    act(() => container.emit("controllerchange"))
    expect(captured.current?.updateAvailable).toBe(true)

    act(() => captured.current?.reload())
    expect(reloadCalls).toBe(1)
  })
})
