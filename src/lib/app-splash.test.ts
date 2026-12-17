import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { installDomGlobals } from "../testing/dom-globals"
import { APP_SPLASH_FADE_MS, bootAfterFirstPaint, dismissSplashWhenRootPaints } from "./app-splash"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe("dismissSplashWhenRootPaints", () => {
  let restoreDom = () => {}
  beforeAll(() => {
    restoreDom = installDomGlobals(new Window({ url: "https://app.test/" }))
  })
  afterEach(() => {
    document.body.innerHTML = ""
  })
  afterAll(() => restoreDom())

  function page(rootContent = "") {
    document.body.innerHTML = `<div id="app-splash"></div><div id="root">${rootContent}</div>`
  }

  it("keeps the icon up while the app has drawn nothing, and fades it out once it has", async () => {
    page()
    dismissSplashWhenRootPaints("app-splash", "root")
    await wait(APP_SPLASH_FADE_MS + 20)
    expect(document.getElementById("app-splash")).not.toBeNull()

    document.getElementById("root")?.append(document.createElement("main"))
    await wait(0)
    expect(document.getElementById("app-splash")?.dataset.leaving).toBe("")
    await wait(APP_SPLASH_FADE_MS + 20)
    expect(document.getElementById("app-splash")).toBeNull()
  })

  it("leaves at once when the app drew before the script ran", async () => {
    page("<main></main>")
    dismissSplashWhenRootPaints("app-splash", "root")
    await wait(APP_SPLASH_FADE_MS + 20)
    expect(document.getElementById("app-splash")).toBeNull()
  })
})

describe("bootAfterFirstPaint", () => {
  let restoreDom = () => {}
  let dir = ""
  beforeAll(async () => {
    restoreDom = installDomGlobals(new Window({ url: "https://app.test/" }))
    dir = await mkdtemp(join(tmpdir(), "boot-after-paint-"))
  })
  afterAll(async () => {
    restoreDom()
    await rm(dir, { recursive: true, force: true })
  })

  const boots = () => Reflect.get(globalThis, "bootCount") ?? 0
  async function bootsReach(count: number) {
    const deadline = Date.now() + 2000
    while (boots() < count && Date.now() < deadline) await wait(5)
    return boots()
  }
  async function entry(name: string) {
    const file = join(dir, `${name}.mjs`)
    await writeFile(file, "globalThis.bootCount = (globalThis.bootCount ?? 0) + 1\n")
    return pathToFileURL(file).href
  }

  it("waits for a frame before it runs the entry", async () => {
    const frames: FrameRequestCallback[] = []
    const realFrame = globalThis.requestAnimationFrame
    globalThis.requestAnimationFrame = (callback) => frames.push(callback)
    try {
      const src = await entry("frame")
      const before = boots()
      bootAfterFirstPaint(src)
      await wait(20)
      expect(boots()).toBe(before)
      frames.forEach((callback) => callback(0))
      expect(await bootsReach(before + 1)).toBe(before + 1)
    } finally {
      globalThis.requestAnimationFrame = realFrame
    }
  })

  it("runs at once in a background tab, where frames never come", async () => {
    const visibility = Object.getOwnPropertyDescriptor(document, "visibilityState")
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" })
    try {
      const src = await entry("hidden")
      const before = boots()
      bootAfterFirstPaint(src)
      expect(await bootsReach(before + 1)).toBe(before + 1)
    } finally {
      if (visibility) Object.defineProperty(document, "visibilityState", visibility)
      else Reflect.deleteProperty(document, "visibilityState")
    }
  })
})
