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

function Loading({ pending }: { pending: boolean }) {
  useSplashHold(pending)
  return null
}

async function render(children: ReactNode) {
  await act(async () => {
    if (!root) {
      container = document.createElement("div")
      document.body.appendChild(container)
      root = createRoot(container)
    }
    root.render(createElement(AppSplashGate, { icon: Icon, label: "Loading" }, children))
  })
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
})
