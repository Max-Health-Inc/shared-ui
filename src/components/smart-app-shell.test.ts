import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { installDomGlobals } from "../testing/dom-globals"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"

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

const { SmartAppShell } = await import("./smart-app-shell")
const { reportAuthError } = await import("../lib/auth-error")
type Props = Parameters<typeof SmartAppShell>[0]

function signedIn(token: boolean): Props["smartAuth"] {
  return {
    handleCallback: async () => ({}),
    isAuthenticated: () => token,
    isTokenExpired: () => false,
    refreshAccessToken: async () => null,
    clearToken: () => {},
    authorize: async () => {},
    logout: () => {},
  }
}

let root: Root

async function render(props: Pick<Props, "smartAuth" | "fullBleed">) {
  const container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  const shell = createElement(SmartAppShell, {
    ...props,
    header: { title: "Header title", icon: () => null },
    title: "Landing title",
    description: "Landing description",
    icon: () => null,
    children: createElement("div", { "data-testid": "app" }, "The app"),
  })
  await act(async () => { root.render(shell) })
  await act(async () => { await Promise.resolve() })
}

const page = () => document.body.textContent ?? ""

describe("SmartAppShell fullBleed", () => {
  afterEach(async () => {
    await act(async () => { root.unmount() })
    document.body.innerHTML = ""
  })

  it("gives the signed-in app the window without the header", async () => {
    await render({ smartAuth: signedIn(true), fullBleed: true })
    expect(page()).toContain("The app")
    expect(page()).not.toContain("Header title")
    expect(document.querySelector("main")).toBeNull()
  })

  it("still offers to sign in again over the app when its session ends", async () => {
    await render({ smartAuth: signedIn(true), fullBleed: true })
    await act(async () => { reportAuthError("Your session has expired. Please sign in again.") })
    expect(page()).toContain("The app")
    expect(page()).toContain("Sign In Again")
  })

  it("keeps the header and the sign-in screen for a visitor who is not signed in", async () => {
    await render({ smartAuth: signedIn(false), fullBleed: true })
    expect(page()).toContain("Header title")
    expect(page()).not.toContain("The app")
  })
})
