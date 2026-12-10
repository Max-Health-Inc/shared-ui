import { afterEach, describe, expect, it } from "bun:test"
import { appBaseUrl, buildAppStoreUrl, buildFhirBaseUrl, configuredAccountUrl, createSmartAppConfig, createSmartAuth, setAccountUrl, setAppBasePath } from "./smart-app-config"
import type { SmartAppConfig } from "./smart-app-config"

function makeConfig(overrides: Partial<SmartAppConfig> = {}): SmartAppConfig {
  return {
    proxyBase: "https://proxy.example.com",
    proxyPrefix: "proxy-smart-backend",
    fhirServerId: "hapi-fhir-server",
    fhirVersion: "R4",
    clientId: "test-client",
    redirectUri: "https://app.example.com/callback",
    scopes: "openid fhirUser",
    ...overrides,
  }
}

describe("buildAppStoreUrl", () => {
  it("points at the store of the proxy the app signs in against", () => {
    expect(buildAppStoreUrl(makeConfig({ proxyBase: "https://proxy.example.com//" }))).toBe("https://proxy.example.com/apps")
  })
})

describe("buildFhirBaseUrl", () => {
  it("assembles the URL from config parts", () => {
    const url = buildFhirBaseUrl(makeConfig())
    expect(url).toBe(
      "https://proxy.example.com/proxy-smart-backend/hapi-fhir-server/R4",
    )
  })

  it("uses custom proxy prefix", () => {
    const url = buildFhirBaseUrl(makeConfig({ proxyPrefix: "custom-backend" }))
    expect(url).toBe(
      "https://proxy.example.com/custom-backend/hapi-fhir-server/R4",
    )
  })

  it("uses custom FHIR version", () => {
    const url = buildFhirBaseUrl(makeConfig({ fhirVersion: "R5" }))
    expect(url).toBe(
      "https://proxy.example.com/proxy-smart-backend/hapi-fhir-server/R5",
    )
  })

  it("handles trailing slash in proxyBase", () => {
    const url = buildFhirBaseUrl(makeConfig({ proxyBase: "https://proxy.example.com/" }))
    expect(url).toBe(
      "https://proxy.example.com/proxy-smart-backend/hapi-fhir-server/R4",
    )
  })

  it("handles multiple trailing slashes in proxyBase", () => {
    const url = buildFhirBaseUrl(makeConfig({ proxyBase: "https://proxy.example.com///" }))
    expect(url).toBe(
      "https://proxy.example.com/proxy-smart-backend/hapi-fhir-server/R4",
    )
  })

  it("does not produce double slashes with empty proxyPrefix", () => {
    const url = buildFhirBaseUrl(makeConfig({ proxyPrefix: "" }))
    expect(url).not.toContain("//hapi")
  })

  it("does not produce double slashes with empty fhirServerId", () => {
    const url = buildFhirBaseUrl(makeConfig({ fhirServerId: "" }))
    expect(url).not.toContain("//R4")
  })

  it("does not produce double slashes with empty fhirVersion", () => {
    const url = buildFhirBaseUrl(makeConfig({ fhirVersion: "" }))
    expect(url).not.toMatch(/\/$/)
  })

  it("does not produce a bare-slash URL with empty proxyBase (non-browser)", () => {
    const url = buildFhirBaseUrl(makeConfig({ proxyBase: "" }))
    // Should not start with / when there's no origin — caller should handle
    // At minimum: must not start with //
    expect(url).not.toMatch(/^\/\//)
  })
})

describe("appBaseUrl", () => {
  it("always ends in a slash, so callers can append a bare path", () => {
    expect(appBaseUrl().endsWith("/")).toBe(true)
  })

  it("never yields an 'undefined' segment when no base is configured", () => {
    expect(appBaseUrl()).not.toContain("undefined")
  })

  it("is the prefix the callback and post-logout URLs are built from", () => {
    const cfg = createSmartAppConfig({ clientId: "x", scopes: "openid", env: {} })
    expect(cfg.redirectUri).toBe(`${appBaseUrl()}callback`)
  })
})

describe("createSmartAppConfig", () => {
  it("does not crash in non-browser environments", () => {
    expect(() =>
      createSmartAppConfig({ clientId: "test", scopes: "openid", env: {} }),
    ).not.toThrow()
  })

  it("uses defaults for clientId and scopes", () => {
    const cfg = createSmartAppConfig({ clientId: "my-app", scopes: "openid fhirUser", env: {} })
    expect(cfg.clientId).toBe("my-app")
    expect(cfg.scopes).toBe("openid fhirUser")
  })

  it("falls back to default proxyPrefix", () => {
    const cfg = createSmartAppConfig({ clientId: "x", scopes: "openid", env: {} })
    expect(cfg.proxyPrefix).toBe("proxy-smart-backend")
  })

  it("falls back to default fhirServerId and fhirVersion", () => {
    const cfg = createSmartAppConfig({ clientId: "x", scopes: "openid", env: {} })
    expect(cfg.fhirServerId).toBe("hapi-fhir-server")
    expect(cfg.fhirVersion).toBe("R4")
  })
})

describe("the env the app passes in", () => {
  // These pin the 0.23.0 regression: this package started shipping BUILT output, so every
  // `import.meta.env.X` it read had already been substituted with the PACKAGE's own build-time
  // value. Consumer variables silently became their fallbacks and BASE_URL froze to "/". The
  // values now arrive as an argument, which is the only form a prebuilt module can honour.
  const env = {
    BASE_URL: "/apps/consent/",
    VITE_PROXY_BASE: "https://proxy.example.com",
    VITE_PROXY_PREFIX: "custom-backend",
    VITE_FHIR_SERVER_ID: "other-server",
    VITE_FHIR_VERSION: "R5",
    VITE_CLIENT_ID: "env-client",
    VITE_SCOPES: "openid launch/patient",
  }

  // The test runner supplies a window, so appBaseUrl() prefixes the origin exactly as it
  // does in a browser. Derived here rather than hardcoded so the assertions state the part
  // that is under test: the base path.
  const origin = typeof window !== "undefined" ? window.location.origin : ""

  afterEach(() => {
    setAppBasePath("/")
  })

  it("overrides every default it supplies", () => {
    const cfg = createSmartAppConfig({ clientId: "fallback", scopes: "openid", env })
    expect(cfg.proxyBase).toBe("https://proxy.example.com")
    expect(cfg.proxyPrefix).toBe("custom-backend")
    expect(cfg.fhirServerId).toBe("other-server")
    expect(cfg.fhirVersion).toBe("R5")
    expect(cfg.clientId).toBe("env-client")
    expect(cfg.scopes).toBe("openid launch/patient")
  })

  it("puts the redirect URI under the app's base, not the origin root", () => {
    const cfg = createSmartAppConfig({ clientId: "x", scopes: "openid", env })
    expect(cfg.redirectUri).toBe(`${origin}/apps/consent/callback`)
  })

  it("lets an explicit redirect URI win over the derived one", () => {
    const cfg = createSmartAppConfig({
      clientId: "x",
      scopes: "openid",
      env: { ...env, VITE_REDIRECT_URI: "https://app.example.com/elsewhere" },
    })
    expect(cfg.redirectUri).toBe("https://app.example.com/elsewhere")
  })

  it("makes the app's base reachable to callers that have no env of their own", () => {
    createSmartAppConfig({ clientId: "x", scopes: "openid", env })
    expect(appBaseUrl()).toBe(`${origin}/apps/consent/`)
  })

  it("keeps the trailing slash for a hand-set base, so the callback stays under it", () => {
    setAppBasePath("/apps/consent")
    expect(appBaseUrl()).toBe(`${origin}/apps/consent/`)
    const cfg = createSmartAppConfig({ clientId: "x", scopes: "openid", env: { BASE_URL: "/viewer" } })
    expect(cfg.redirectUri).toBe(`${origin}/viewer/callback`)
  })

  it("treats an absent or empty BASE_URL as the origin root", () => {
    createSmartAppConfig({ clientId: "x", scopes: "openid", env: { BASE_URL: "" } })
    expect(appBaseUrl()).toBe(`${origin}/`)
  })
})

describe("createSmartAuth", () => {
  it("instantiates the SmartAuth class with correct options", () => {
    let capturedOpts: Record<string, string> | undefined
    class MockSmartAuth {
      constructor(opts: Record<string, string>) {
        capturedOpts = opts
      }
    }
    const config = makeConfig()
    const result = createSmartAuth({
      config,
      SmartAuth: MockSmartAuth,
      storagePrefix: "test_",
    })
    expect(result.smartAuth).toBeInstanceOf(MockSmartAuth)
    expect(result.fhirBaseUrl).toBe(
      "https://proxy.example.com/proxy-smart-backend/hapi-fhir-server/R4",
    )
    expect(capturedOpts?.clientId).toBe("test-client")
    expect(capturedOpts?.storagePrefix).toBe("test_")
    expect(capturedOpts?.scopes).toBe("openid fhirUser")
  })

  it("names further resources only when given", () => {
    const captured: Record<string, unknown>[] = []
    class MockSmartAuth {
      constructor(opts: Record<string, unknown>) {
        captured.push(opts)
      }
    }
    createSmartAuth({ config: makeConfig(), SmartAuth: MockSmartAuth, storagePrefix: "a_", resources: ["https://app.example.com/api/billing"] })
    createSmartAuth({ config: makeConfig(), SmartAuth: MockSmartAuth, storagePrefix: "b_" })
    expect(captured[0]?.resources).toEqual(["https://app.example.com/api/billing"])
    expect(captured[1]).not.toHaveProperty("resources")
  })

  it("does not crash in non-browser environments", () => {
    class MockSmartAuth {
      constructor(_opts: Record<string, string>) { /* noop */ }
    }
    expect(() =>
      createSmartAuth({
        config: makeConfig(),
        SmartAuth: MockSmartAuth,
        storagePrefix: "test_",
      }),
    ).not.toThrow()
  })
})

describe("account URL", () => {
  afterEach(() => setAccountUrl(undefined))

  it("comes from VITE_ACCOUNT_URL, so the shell header links the signed-in user to it", () => {
    const config = createSmartAppConfig({ clientId: "app", scopes: "openid", env: { VITE_ACCOUNT_URL: "https://example.com/account" } })
    expect(config.accountUrl).toBe("https://example.com/account")
    expect(configuredAccountUrl()).toBe("https://example.com/account")
  })

  it("is unset when the env leaves it out or blank", () => {
    expect(createSmartAppConfig({ clientId: "app", scopes: "openid", env: { VITE_ACCOUNT_URL: " " } }).accountUrl).toBeUndefined()
    expect(createSmartAppConfig({ clientId: "app", scopes: "openid", env: {} }).accountUrl).toBeUndefined()
  })
})
