import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { parseBrandBundle, resolveBrandBundleUrl, setBrandingSource } from "./use-branding"

const BRAND_EXT_URL = "http://hl7.org/fhir/StructureDefinition/organization-brand"

function makeBundle(org: Record<string, unknown> = {}) {
  return {
    entry: [{ resource: { resourceType: "Organization", ...org } }],
  }
}

describe("parseBrandBundle", () => {
  it("returns fallback for null input", () => {
    const result = parseBrandBundle(null)
    expect(result).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })

  it("returns fallback for undefined input", () => {
    const result = parseBrandBundle(undefined)
    expect(result).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })

  it("returns fallback for non-object input", () => {
    const result = parseBrandBundle("not a bundle")
    expect(result).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })

  it("returns fallback for empty bundle", () => {
    const result = parseBrandBundle({})
    expect(result).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })

  it("returns fallback when entries is not an array", () => {
    const result = parseBrandBundle({ entry: "invalid" })
    expect(result).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })

  it("returns fallback when no Organization resource exists", () => {
    const result = parseBrandBundle({
      entry: [{ resource: { resourceType: "Patient", name: "Test" } }],
    })
    expect(result).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })

  it("extracts organization name", () => {
    const result = parseBrandBundle(makeBundle({ name: "Acme Health" }))
    expect(result.name).toBe("Acme Health")
  })

  it("falls back to default name when org has no name", () => {
    const result = parseBrandBundle(makeBundle({}))
    expect(result.name).toBe("Proxy Smart")
  })

  it("falls back to default name when org name is empty string", () => {
    const result = parseBrandBundle(makeBundle({ name: "" }))
    expect(result.name).toBe("Proxy Smart")
  })

  it("extracts logo URL from brand extension", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        extension: [
          {
            url: BRAND_EXT_URL,
            extension: [
              { url: "brandLogo", valueUrl: "https://acme.com/logo.png" },
            ],
          },
        ],
      }),
    )
    expect(result.logoUrl).toBe("https://acme.com/logo.png")
  })

  it("returns null logoUrl when brand extension has no logo", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        extension: [
          {
            url: BRAND_EXT_URL,
            extension: [{ url: "otherField", valueUrl: "https://other.com" }],
          },
        ],
      }),
    )
    expect(result.logoUrl).toBeNull()
  })

  it("returns null logoUrl when extension URL doesn't match", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        extension: [
          {
            url: "http://example.com/other",
            extension: [
              { url: "brandLogo", valueUrl: "https://acme.com/logo.png" },
            ],
          },
        ],
      }),
    )
    expect(result.logoUrl).toBeNull()
  })

  it("extracts website from telecom", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        telecom: [{ system: "url", value: "https://acme.com" }],
      }),
    )
    expect(result.website).toBe("https://acme.com")
  })

  it("returns null website when no url telecom exists", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        telecom: [{ system: "phone", value: "+1-555-0100" }],
      }),
    )
    expect(result.website).toBeNull()
  })

  it("extracts all fields from a complete bundle", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme Health",
        extension: [
          {
            url: BRAND_EXT_URL,
            extension: [
              { url: "brandLogo", valueUrl: "https://acme.com/logo.svg" },
            ],
          },
        ],
        telecom: [
          { system: "phone", value: "+1-555-0100" },
          { system: "url", value: "https://acme.com" },
        ],
      }),
    )
    expect(result).toEqual({
      name: "Acme Health",
      logoUrl: "https://acme.com/logo.svg",
      website: "https://acme.com",
    })
  })

  it("handles null entry items without crashing", () => {
    const result = parseBrandBundle({
      entry: [null, undefined, { resource: { resourceType: "Organization", name: "OK" } }],
    })
    expect(result.name).toBe("OK")
  })

  it("handles entry with missing resource gracefully", () => {
    const result = parseBrandBundle({
      entry: [{}, { resource: { resourceType: "Organization", name: "Found" } }],
    })
    expect(result.name).toBe("Found")
  })

  it("handles extension array with null entries", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        extension: [null, undefined, { url: BRAND_EXT_URL, extension: [{ url: "brandLogo", valueUrl: "https://logo.png" }] }],
      }),
    )
    expect(result.logoUrl).toBe("https://logo.png")
  })

  it("handles telecom array with null entries", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        telecom: [null, undefined, { system: "url", value: "https://acme.com" }],
      }),
    )
    expect(result.website).toBe("https://acme.com")
  })

  it("handles brand extension with no inner extension array", () => {
    const result = parseBrandBundle(
      makeBundle({
        name: "Acme",
        extension: [{ url: BRAND_EXT_URL }],
      }),
    )
    expect(result.logoUrl).toBeNull()
  })

  it("returns fallback for numeric input", () => {
    expect(parseBrandBundle(42)).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })

  it("returns fallback for array input (not a FHIR object)", () => {
    expect(parseBrandBundle([1, 2, 3])).toEqual({ name: "Proxy Smart", logoUrl: null, website: null })
  })
})

describe("resolveBrandBundleUrl", () => {
  const FHIR = "https://api.example.org/proxy/hapi/R4"
  const answer = (body: unknown, status = 200): typeof fetch =>
    async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

  beforeEach(() => setBrandingSource(null))
  afterEach(() => setBrandingSource(null))

  it("keeps the same-origin bundle when the app registered no FHIR server", async () => {
    expect(await resolveBrandBundleUrl(answer({}))).toBe("/branding.json")
  })

  it("uses the bundle the server advertises in its SMART configuration", async () => {
    setBrandingSource(`${FHIR}/`)
    expect(await resolveBrandBundleUrl(answer({ user_access_brand_bundle: "https://brands.example.org/b.json" })))
      .toBe("https://brands.example.org/b.json")
  })

  it("falls back to the FHIR server's origin, not the app's, when nothing is advertised", async () => {
    setBrandingSource(FHIR)
    expect(await resolveBrandBundleUrl(answer({ issuer: "x" }))).toBe("https://api.example.org/branding.json")
    expect(await resolveBrandBundleUrl(answer({}, 404))).toBe("https://api.example.org/branding.json")
  })

  it("falls back the same way when the configuration cannot be fetched", async () => {
    setBrandingSource(FHIR)
    const failing: typeof fetch = async () => { throw new TypeError("network") }
    expect(await resolveBrandBundleUrl(failing)).toBe("https://api.example.org/branding.json")
  })

  it("reads the brand bundle from the configuration the app already discovered", async () => {
    let asked = 0
    setBrandingSource(FHIR, async (base) => {
      asked += base === FHIR ? 1 : 0
      return { user_access_brand_bundle: "https://brands.example.org/shared.json" }
    })
    const fetchFn = (() => { throw new Error("branding fetched the configuration itself") }) as unknown as typeof fetch
    expect(await resolveBrandBundleUrl(fetchFn)).toBe("https://brands.example.org/shared.json")
    expect(asked).toBe(1)
  })
})

describe("parseBrandBundle selection", () => {
  const endpoint = (id: string, address: string) => ({ resource: { resourceType: "Endpoint", id, address } })
  const org = (id: string, name: string, endpoints: string[], extra: Record<string, unknown> = {}) => ({
    resource: { resourceType: "Organization", id, name, endpoint: endpoints.map((e) => ({ reference: `Endpoint/${e}` })), ...extra },
  })
  const bundle = {
    entry: [
      org("primary", "Acme Health", ["main", "lab"], { identifier: [{ system: "urn:ietf:rfc:3986", value: "https://acme.example" }] }),
      endpoint("main", "https://acme.example/proxy-smart-backend/main/R4"),
      endpoint("lab", "https://acme.example/proxy-smart-backend/lab/R4"),
      org("lab-brand", "Acme Lab", ["lab"], { partOf: { reference: "Organization/primary" }, identifier: [{ value: "https://lab.acme.example" }] }),
    ],
  }

  it("names the narrowest brand listing the active endpoint", () => {
    expect(parseBrandBundle(bundle, { endpointAddress: "https://acme.example/proxy-smart-backend/lab/R4/" }).name).toBe("Acme Lab")
    expect(parseBrandBundle(bundle, { endpointAddress: "https://acme.example/proxy-smart-backend/main/R4" }).name).toBe("Acme Health")
  })

  it("names the sub-brand when it and its parent list only that endpoint", () => {
    const single = { entry: [org("group", "Acme Group", ["lab"]), endpoint("lab", "https://acme.example/proxy-smart-backend/lab/R4"), org("clinic", "Acme Clinic", ["lab"], { partOf: { reference: "Organization/group" } })] }
    expect(parseBrandBundle(single, { endpointAddress: "https://acme.example/proxy-smart-backend/lab/R4" }).name).toBe("Acme Clinic")
  })

  it("names the parent when several sub-brands share the endpoint", () => {
    const shared = { entry: [...bundle.entry, org("lab-2", "Acme Lab East", ["lab"], { partOf: { reference: "Organization/primary" } })] }
    expect(parseBrandBundle(shared, { endpointAddress: "https://acme.example/proxy-smart-backend/lab/R4" }).name).toBe("Acme Health")
  })

  it("falls back to the brand user_access_brand_identifier names, then to the first", () => {
    expect(parseBrandBundle(bundle, { identifier: { value: "https://lab.acme.example" } }).name).toBe("Acme Lab")
    expect(parseBrandBundle(bundle, { endpointAddress: "https://elsewhere.example/fhir", identifier: { system: "urn:ietf:rfc:3986", value: "https://nope.example" } }).name).toBe("Acme Health")
  })
})
