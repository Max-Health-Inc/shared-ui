import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { act, createElement, Fragment, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { installDomGlobals } from "../testing/dom-globals"
import { useSplashHold } from "../hooks/use-splash-hold"
import { AppSplashGate, PageLoader } from "./loader"

const win = new Window({ url: "https://app.example.com/" })
let restoreDom = installDomGlobals(win)
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true)
beforeAll(() => {
  restoreDom()
  restoreDom = installDomGlobals(win)
})
afterAll(() => {
  restoreDom()
})

const Icon = () => createElement("svg")
let root: Root | undefined
let container: HTMLElement

function Loading({ pending, quiet = false }: { pending: boolean; quiet?: boolean }) {
  useSplashHold(pending, { quiet })
  return null
}

async function render(children: ReactNode, prerendered = false) {
  await act(async () => {
    if (!root) {
      container = document.createElement("div")
      document.body.appendChild(container)
      root = createRoot(container)
    }
    root.render(createElement(AppSplashGate, { icon: Icon, label: "Loading", prerendered }, children))
  })
}

function splashDrawn(): boolean {
  return container.querySelector("[data-slot=app-splash]") !== null
}

function splashUp(): boolean {
  const splash = container.querySelector("[data-slot=app-splash]")
  return splash !== null && !splash.hasAttribute("data-leaving")
}

afterEach(async () => {
  await act(async () => { root?.unmount() })
  root = undefined
  container.remove()
})

describe("AppSplashGate", () => {
  it("lifts at once when nothing holds it", async () => {
    await render(createElement("p", null, "ready"))
    expect(splashUp()).toBe(false)
  })

  it("stays up while any view is still loading, and lifts when the last one is done", async () => {
    await render(createElement(Fragment, null, createElement(Loading, { pending: true }), createElement(Loading, { pending: true })))
    expect(splashUp()).toBe(true)
    await render(createElement(Fragment, null, createElement(Loading, { pending: false }), createElement(Loading, { pending: true })))
    expect(splashUp()).toBe(true)
    await render(createElement(Fragment, null, createElement(Loading, { pending: false }), createElement(Loading, { pending: false })))
    expect(splashUp()).toBe(false)
  })

  it("hands over from one loading view to the next in the same commit without lifting", async () => {
    await render(createElement(Loading, { key: "session", pending: true }))
    await render(createElement(Loading, { key: "view", pending: true }))
    expect(splashUp()).toBe(true)
  })

  it("is held by a mounted page loader", async () => {
    await render(createElement(PageLoader))
    expect(splashUp()).toBe(true)
  })

  it("lifts once: later loading leaves the splash down", async () => {
    await render(createElement(Loading, { pending: false }))
    await render(createElement(Loading, { pending: true }))
    expect(splashUp()).toBe(false)
  })

  describe("over a prerendered page", () => {
    it("draws no splash while a quiet hold waits, so the page stays on screen", async () => {
      await render(createElement(Loading, { pending: true, quiet: true }), true)
      expect(splashDrawn()).toBe(false)
    })

    it("puts the splash up when the app turns out to need loading, and lifts it once that is done", async () => {
      await render(createElement(Loading, { key: "session", pending: true, quiet: true }), true)
      await render(createElement(Loading, { key: "app", pending: true }), true)
      expect(splashUp()).toBe(true)
      await render(createElement(Loading, { key: "app", pending: false }), true)
      expect(splashUp()).toBe(false)
    })

    it("lifts for good once the quiet hold is released, so later loading never covers the page", async () => {
      await render(createElement(Loading, { key: "session", pending: true, quiet: true }), true)
      await render(createElement(Loading, { key: "session", pending: false, quiet: true }), true)
      await render(createElement(Loading, { key: "later", pending: true }), true)
      expect(splashDrawn()).toBe(false)
    })
  })
})
