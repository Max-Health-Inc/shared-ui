import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { installDomGlobals } from "../testing/dom-globals"
import { APP_SPLASH_FADE_MS, dismissSplashWhenRootPaints } from "./app-splash"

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
