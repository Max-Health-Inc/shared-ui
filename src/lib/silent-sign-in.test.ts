import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { claimWhenSignedIn, probeSession, silentSignIn } from "./silent-sign-in"

const store = new Map<string, string>()
const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage")

beforeEach(() => {
  store.clear()
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
    },
  })
})

afterEach(() => {
  if (original) Object.defineProperty(globalThis, "sessionStorage", original)
  else Reflect.deleteProperty(globalThis, "sessionStorage")
})

describe("silentSignIn", () => {
  it("allows one attempt per session", () => {
    const silent = silentSignIn("k")
    expect(silent.claim()).toBe(true)
    expect(silent.claim()).toBe(false)
    expect(silent.attempted()).toBe(true)
  })

  it("stays signed out after a sign-out, and re-arms once a session is live", () => {
    const silent = silentSignIn("k")
    silent.suppress()
    expect(silent.claim()).toBe(false)
    silent.rearm()
    expect(silent.claim()).toBe(true)
  })

  it("never attempts without session storage", () => {
    Reflect.deleteProperty(globalThis, "sessionStorage")
    expect(silentSignIn("k").claim()).toBe(false)
  })
})

describe("claimWhenSignedIn", () => {
  it("keeps the attempt for later while there is no session", async () => {
    const silent = silentSignIn("k")
    expect(await claimWhenSignedIn(silent, async () => false)).toBe(false)
    expect(silent.attempted()).toBe(false)
    expect(await claimWhenSignedIn(silent, async () => true)).toBe(true)
    expect(await claimWhenSignedIn(silent, async () => true)).toBe(false)
  })

  it("lets the attempt find out without a probe or an answer", async () => {
    expect(await claimWhenSignedIn(silentSignIn("a"), undefined)).toBe(true)
    expect(await claimWhenSignedIn(silentSignIn("b"), () => Promise.reject(new Error("offline")))).toBe(true)
  })
})

describe("probeSession", () => {
  const answering = (body: unknown, status = 200): typeof fetch =>
    (async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as unknown as typeof fetch

  it("reads only an explicit inactive as no session", async () => {
    expect(await probeSession("https://idp.example/session", answering({ active: false }))()).toBe(false)
    expect(await probeSession("https://idp.example/session", answering({ active: true }))()).toBe(true)
    expect(await probeSession("https://idp.example/session", answering({}))()).toBe(true)
    expect(await probeSession("https://idp.example/session", answering({ active: false }, 500))()).toBe(true)
  })

  it("sends the browser's credentials, which carry the provider's session cookie", async () => {
    let sent: RequestInit | undefined
    const fetchFn = (async (_url: unknown, init?: RequestInit) => {
      sent = init
      return new Response(JSON.stringify({ active: true }))
    }) as unknown as typeof fetch
    await probeSession("https://idp.example/session", fetchFn)()
    expect(sent?.credentials).toBe("include")
  })
})
