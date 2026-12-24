import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { act, createElement } from "react"
import type { Root } from "react-dom/client"
import { installDomGlobals } from "../testing/dom-globals"
import { hasPrerender, mountApp } from "./mount-app"

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true)

const window = new Window({ url: "https://app.test/" })
let restoreDom: () => void = () => {}

beforeEach(() => {
  restoreDom = installDomGlobals(window)
  document.body.innerHTML = ""
})

afterEach(() => {
  restoreDom()
})

describe("mountApp", () => {
  it("renders the app into #root", () => {
    document.body.innerHTML = '<div id="root"></div>'
    let root: Root | undefined
    act(() => { root = mountApp(createElement("p", null, "hello")) })
    expect(document.getElementById("root")?.textContent).toBe("hello")
    act(() => { root?.unmount() })
  })

  it("renders into another element when asked", () => {
    document.body.innerHTML = '<main id="app"></main>'
    let root: Root | undefined
    act(() => { root = mountApp(createElement("p", null, "there"), { rootId: "app" }) })
    expect(document.getElementById("app")?.textContent).toBe("there")
    act(() => { root?.unmount() })
  })

  it("hydrates prerendered markup in place when asked", async () => {
    document.body.innerHTML = '<div id="root"><p>hello</p></div>'
    const served = document.querySelector("p")
    expect(hasPrerender()).toBe(true)
    const errors: unknown[] = []
    const realError = console.error
    console.error = (...args: unknown[]) => { errors.push(args) }
    let root: Root | undefined
    try {
      await act(async () => { root = mountApp(createElement("p", null, "hello"), { hydrate: true }) })
    } finally {
      console.error = realError
    }
    expect(document.querySelector("p")).toBe(served)
    expect(errors).toEqual([])
    act(() => { root?.unmount() })
  })

  it("renders from scratch when asked to hydrate an empty root", () => {
    document.body.innerHTML = '<div id="root"></div>'
    expect(hasPrerender()).toBe(false)
    let root: Root | undefined
    act(() => { root = mountApp(createElement("p", null, "fresh"), { hydrate: true }) })
    expect(document.getElementById("root")?.textContent).toBe("fresh")
    act(() => { root?.unmount() })
  })

  it("names the missing element", () => {
    expect(() => mountApp(createElement("p"))).toThrow("index.html has no #root")
  })
})
