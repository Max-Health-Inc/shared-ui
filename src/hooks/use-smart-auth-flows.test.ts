import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { installDomGlobals } from "../testing/dom-globals"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"

const win = new Window({ url: "https://app.example.com/?StudyInstanceUID=1.2.3" })
let restoreDom = installDomGlobals(win)
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true)
beforeAll(() => {
  restoreDom()
  restoreDom = installDomGlobals(win)
})
afterAll(() => {
  restoreDom()
})

const { isSilentSignInRefusal, useSmartAuth } = await import("./use-smart-auth")
const { reportAuthError } = await import("../lib/auth-error")
type Options = Parameters<typeof useSmartAuth>[0]
type Result = ReturnType<typeof useSmartAuth>

interface FakeAuth {
  authorizeCalls: Array<{ prompt?: string } | undefined>
  token: boolean
  expired: boolean
  refreshes: boolean
  callbacks?: number
  popup?: () => Promise<unknown>
  relays?: boolean
  refreshCalls?: number
}

function fakeSmartAuth(state: FakeAuth): Options["smartAuth"] {
  return {
    handleCallback: async () => {
      state.callbacks = (state.callbacks ?? 0) + 1
      return {}
    },
    isAuthenticated: () => state.token,
    isTokenExpired: () => state.expired,
    refreshAccessToken: async () => {
      state.refreshCalls = (state.refreshCalls ?? 0) + 1
      return state.refreshes ? {} : null
    },
    clearToken: () => { state.token = false },
    authorize: async (options) => { state.authorizeCalls.push(options) },
    logout: () => {},
    ...(state.popup ? { authorizeInPopup: state.popup } : {}),
    ...(state.relays === undefined ? {} : { relayCallbackToOpener: () => state.relays === true }),
  }
}

function failure(name: string): Error {
  const error = new Error(name)
  error.name = name
  return error
}

let root: Root
let latest: Result | null = null

function Probe(props: Options) {
  latest = useSmartAuth(props)
  return null
}

async function render(props: Options) {
  const container = document.createElement("div")
  root = createRoot(container)
  await act(async () => { root.render(createElement(Probe, props)) })
  await act(async () => { await Promise.resolve() })
}

function goTo(url: string) {
  win.happyDOM.setURL(url)
}

describe("silent sign-in", () => {
  let auth: FakeAuth

  beforeEach(() => {
    win.sessionStorage.clear()
    goTo("https://app.example.com/?StudyInstanceUID=1.2.3")
    auth = { authorizeCalls: [], token: false, expired: false, refreshes: false }
    latest = null
  })

  afterEach(async () => {
    await act(async () => { root.unmount() })
  })

  it("asks the identity provider without interaction before showing sign-in", async () => {
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true })
    expect(auth.authorizeCalls).toEqual([{ prompt: "none" }])
    expect(latest?.state).toBe("loading")
  })

  it("shows the ordinary sign-in when the provider needs the user, and keeps the deep link", async () => {
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true })
    await act(async () => { root.unmount() })

    goTo("https://app.example.com/callback?error=login_required&state=s")
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true })

    expect(latest?.state).toBe("unauthenticated")
    expect(latest?.error).toBeNull()
    expect(auth.authorizeCalls).toHaveLength(1)
    expect(`${win.location.pathname}${win.location.search}`).toBe("/?StudyInstanceUID=1.2.3")
  })

  it("tries silently once per browser session, so a refusal never loops", async () => {
    win.sessionStorage.setItem("__smart_silent_attempted__", "1")
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true })
    expect(auth.authorizeCalls).toHaveLength(0)
    expect(latest?.state).toBe("unauthenticated")
  })

  it("tries silently when a stored session can no longer be refreshed", async () => {
    auth.token = true
    auth.expired = true
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true })
    expect(auth.authorizeCalls).toEqual([{ prompt: "none" }])
  })

  it("asks the session probe first and stays put when there is no session to reuse", async () => {
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true, sessionProbe: async () => false })
    expect(auth.authorizeCalls).toHaveLength(0)
    expect(latest?.state).toBe("unauthenticated")
    expect(win.sessionStorage.getItem("__smart_silent_attempted__")).toBeNull()
  })

  it("signs in silently when the probe finds a session", async () => {
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true, sessionProbe: async () => true })
    expect(auth.authorizeCalls).toEqual([{ prompt: "none" }])
  })

  it("still tries when the probe cannot answer", async () => {
    await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true, sessionProbe: () => Promise.reject(new Error("offline")) })
    expect(auth.authorizeCalls).toEqual([{ prompt: "none" }])
  })

  describe("coming back to a signed-out tab", () => {
    const comeBack = () => act(async () => {
      window.dispatchEvent(new Event("focus"))
      await Promise.resolve()
    })

    it("signs in silently once the user has signed in elsewhere", async () => {
      let signedInElsewhere = false
      await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true, sessionProbe: async () => signedInElsewhere })
      expect(auth.authorizeCalls).toHaveLength(0)
      signedInElsewhere = true
      await comeBack()
      expect(auth.authorizeCalls).toEqual([{ prompt: "none" }])
    })

    it("does not retry an attempt that was already spent, by a refusal or a sign-out", async () => {
      win.sessionStorage.setItem("__smart_silent_attempted__", "1")
      await render({ smartAuth: fakeSmartAuth(auth), silentSignIn: true, sessionProbe: async () => true })
      await comeBack()
      expect(auth.authorizeCalls).toHaveLength(0)
    })

    it("stays on the page when the probe cannot answer", async () => {
      let answers = true
      await render({
        smartAuth: fakeSmartAuth(auth),
        silentSignIn: true,
        sessionProbe: () => (answers ? Promise.resolve(false) : Promise.reject(new Error("offline"))),
      })
      answers = false
      await comeBack()
      expect(auth.authorizeCalls).toHaveLength(0)
      expect(latest?.state).toBe("unauthenticated")
    })
  })

  it("leaves apps that did not opt in on their sign-in page", async () => {
    await render({ smartAuth: fakeSmartAuth(auth) })
    expect(auth.authorizeCalls).toHaveLength(0)
    expect(latest?.state).toBe("unauthenticated")
  })
})

describe("isSilentSignInRefusal", () => {
  it("recognizes the errors a prompt=none request can come back with", () => {
    expect(isSilentSignInRefusal("?error=login_required")).toBe(true)
    expect(isSilentSignInRefusal("?error=interaction_required&state=x")).toBe(true)
    expect(isSilentSignInRefusal("?error=access_denied")).toBe(false)
    expect(isSilentSignInRefusal("?code=abc")).toBe(false)
  })
})

describe("signing in again after the session ends mid-use", () => {
  let auth: FakeAuth

  beforeEach(() => {
    win.sessionStorage.clear()
    goTo("https://app.example.com/records")
    auth = { authorizeCalls: [], token: true, expired: false, refreshes: false, relays: false }
    latest = null
  })

  afterEach(async () => {
    await act(async () => { root.unmount() })
  })

  async function expire() {
    await act(async () => { reportAuthError("Your session has expired. Please sign in again.") })
  }

  async function signInAgain() {
    await act(async () => { latest?.handleReauthenticate() })
    await act(async () => { await Promise.resolve() })
  }

  it("keeps the page and resumes once the popup signs in", async () => {
    auth.popup = async () => ({})
    await render({ smartAuth: fakeSmartAuth(auth) })
    await expire()
    expect(latest?.state).toBe("session-expired")
    expect(latest?.resumable).toBe(true)

    await signInAgain()

    expect(latest?.state).toBe("authenticated")
    expect(latest?.resumable).toBe(false)
    expect(latest?.error).toBeNull()
    expect(auth.authorizeCalls).toHaveLength(0)
  })

  it("stays put when the user closes the popup", async () => {
    auth.popup = () => Promise.reject(failure("PopupClosedError"))
    await render({ smartAuth: fakeSmartAuth(auth) })
    await expire()
    await signInAgain()

    expect(latest?.state).toBe("session-expired")
    expect(auth.authorizeCalls).toHaveLength(0)
  })

  it("falls back to the redirect when the browser blocks the popup", async () => {
    auth.popup = () => Promise.reject(failure("PopupBlockedError"))
    await render({ smartAuth: fakeSmartAuth(auth) })
    await expire()
    await signInAgain()

    expect(auth.authorizeCalls).toHaveLength(1)
    expect(win.sessionStorage.getItem("__smart_deeplink__")).toBe("/records")
  })

  it("redirects when the auth object cannot open a popup", async () => {
    await render({ smartAuth: fakeSmartAuth(auth) })
    await expire()
    await signInAgain()

    expect(auth.authorizeCalls).toHaveLength(1)
  })

  it("does not count an expiry found at page load as resumable", async () => {
    auth.expired = true
    await render({ smartAuth: fakeSmartAuth(auth) })

    expect(latest?.state).toBe("session-expired")
    expect(latest?.resumable).toBe(false)
  })

  it("hands the callback to the opener when it lands in the popup", async () => {
    auth.relays = true
    goTo("https://app.example.com/callback?code=c&state=s.popup")
    await render({ smartAuth: fakeSmartAuth(auth) })

    expect(auth.callbacks).toBeUndefined()
    expect(latest?.state).toBe("loading")
  })
})

describe("redirecting", () => {
  let auth: FakeAuth

  beforeEach(() => {
    win.sessionStorage.clear()
    goTo("https://app.example.com/")
    auth = { authorizeCalls: [], token: false, expired: false, refreshes: false }
    latest = null
  })

  afterEach(async () => {
    await act(async () => { root.unmount() })
  })

  it("holds from the sign-in click while the redirect is under way", async () => {
    await render({ smartAuth: fakeSmartAuth(auth) })
    expect(latest?.redirecting).toBe(false)

    await act(async () => { await latest?.handleLogin() })

    expect(latest?.redirecting).toBe(true)
    expect(auth.authorizeCalls).toHaveLength(1)
  })

  it("lets the user retry when the redirect cannot start", async () => {
    await render({ smartAuth: fakeSmartAuth(auth), startAuth: () => Promise.reject(new Error("discovery failed")) })

    await act(async () => { await latest?.handleLogin() })

    expect(latest?.redirecting).toBe(false)
    expect(latest?.state).toBe("error")
    expect(latest?.error).toBe("discovery failed")
  })
})

describe("a session ended in another app", () => {
  let auth: FakeAuth

  beforeEach(() => {
    win.sessionStorage.clear()
    goTo("https://app.example.com/records")
    auth = { authorizeCalls: [], token: true, expired: false, refreshes: true }
    latest = null
  })

  afterEach(async () => {
    await act(async () => { root.unmount() })
  })

  const comeBack = () => act(async () => {
    document.dispatchEvent(new Event("visibilitychange"))
    await Promise.resolve()
  })

  it("is noticed when the member comes back to the app, and asks them to sign in again", async () => {
    await render({ smartAuth: fakeSmartAuth(auth) })
    expect(latest?.state).toBe("authenticated")

    auth.refreshes = false
    await comeBack()

    expect(latest?.state).toBe("session-expired")
    expect(latest?.resumable).toBe(true)
    expect(auth.token).toBe(false)
  })

  it("leaves a session that still stands alone", async () => {
    await render({ smartAuth: fakeSmartAuth(auth) })
    await comeBack()

    expect(latest?.state).toBe("authenticated")
    expect(auth.refreshCalls).toBe(1)
  })

  it("asks the provider at most once a minute, however often the member switches tabs", async () => {
    await render({ smartAuth: fakeSmartAuth(auth) })
    await comeBack()
    await comeBack()

    expect(auth.refreshCalls).toBe(1)
  })
})
