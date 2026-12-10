import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { createBffSessionAuth } from "./bff-session-auth"

const PATHS = { logout: "/auth/logout", session: "/auth/session" }
const original = Object.getOwnPropertyDescriptor(globalThis, "window")

beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { pathname: "/studies", search: "?study=1", hash: "#s" } },
  })
})

afterEach(() => {
  if (original) Object.defineProperty(globalThis, "window", original)
  else Reflect.deleteProperty(globalThis, "window")
})

function harness(answers: unknown[]) {
  const navigated: string[] = []
  const posted: string[] = []
  const asked: string[] = []
  const auth = createBffSessionAuth({
    paths: PATHS,
    loginHref: (next, silent) => `/auth/login?next=${encodeURIComponent(next)}${silent ? "&prompt=none" : ""}`,
    fetchFn: (input) => {
      asked.push(String(input))
      return Promise.resolve(Response.json(answers.shift() ?? { signedIn: false }))
    },
    navigate: (url) => { navigated.push(url) },
    submitLogout: (path) => { posted.push(path) },
  })
  return { auth, navigated, posted, asked }
}

describe("createBffSessionAuth", () => {
  it("knows the launch context and id_token the server reports, and nothing it was not told", async () => {
    const { auth, asked } = harness([{ signedIn: true, patient: "Patient/9", fhirUser: "Practitioner/7", id_token: "id", access_token: "leaked" }])

    expect(auth.isAuthenticated()).toBe(false)
    await auth.load()

    expect(asked).toEqual(["/auth/session"])
    expect(auth.isAuthenticated()).toBe(true)
    expect(auth.isTokenExpired()).toBe(false)
    expect(auth.getToken()).toEqual({ patient: "Patient/9", fhirUser: "Practitioner/7", id_token: "id" })
  })

  it("reports a session the server ended on recheck", async () => {
    const { auth } = harness([{ signedIn: true }, { signedIn: false }])
    await auth.load()

    expect(await auth.refreshAccessToken()).toBeNull()
    expect(auth.isAuthenticated()).toBe(false)
  })

  it("signs in through the server, back to the same page, silently when asked", async () => {
    const { auth, navigated } = harness([])

    await auth.authorize()
    await auth.authorize({ prompt: "none" })

    expect(navigated).toEqual([
      "/auth/login?next=%2Fstudies%3Fstudy%3D1%23s",
      "/auth/login?next=%2Fstudies%3Fstudy%3D1%23s&prompt=none",
    ])
  })

  it("signs out with a POST the server answers with the IdP's sign-out", async () => {
    const { auth, posted } = harness([{ signedIn: true }])
    await auth.load()

    auth.logout()

    expect(posted).toEqual(["/auth/logout"])
    expect(auth.isAuthenticated()).toBe(false)
  })
})
