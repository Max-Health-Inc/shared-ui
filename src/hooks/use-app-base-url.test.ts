import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { act, createElement } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { installDomGlobals } from "../testing/dom-globals"
import { useAppBaseUrl } from "./use-app-base-url"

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

let root: Root | undefined
afterEach(async () => {
  await act(async () => { root?.unmount() })
  root = undefined
  document.body.innerHTML = ""
})

function Home() {
  return createElement("a", { href: useAppBaseUrl() }, "home")
}

describe("useAppBaseUrl", () => {
  it("hydrates the base path the server rendered, then links the full URL", async () => {
    const container = document.createElement("div")
    container.innerHTML = renderToString(createElement(Home))
    document.body.appendChild(container)
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/")
    const errors: unknown[] = []
    const realError = console.error
    console.error = (...args: unknown[]) => { errors.push(args) }
    try {
      await act(async () => { root = hydrateRoot(container, createElement(Home)) })
    } finally {
      console.error = realError
    }
    expect(errors).toEqual([])
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://app.example.com/")
  })
})
