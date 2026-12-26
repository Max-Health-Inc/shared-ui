import { useState, useEffect } from 'react'

// Minimal inline types for FHIR brand bundle parsing (avoids external dependency)
interface BundleExtensionInner {
  url: string
  valueUrl?: string
}

interface BundleExtension {
  url: string
  extension?: BundleExtensionInner[]
}

interface BundleTelecom {
  system?: string
  value?: string
}

interface BundleIdentifier {
  system?: string
  value?: string
}

interface BundleEntry {
  resource?: {
    resourceType?: string
    id?: string
    name?: string
    address?: string
    endpoint?: ({ reference?: string } | null | undefined)[]
    partOf?: unknown
    identifier?: (BundleIdentifier | null | undefined)[]
    extension?: (BundleExtension | null | undefined)[]
    telecom?: (BundleTelecom | null | undefined)[]
  }
}

type BundleResource = NonNullable<BundleEntry['resource']>

/** Which brand the app is under: the endpoint it signs in to, else the server's `user_access_brand_identifier`. */
export interface BrandSelection {
  endpointAddress?: string | null
  identifier?: { system?: string; value: string } | null
}

export interface BrandInfo {
  /** null when the server names no brand, or it could not be read. */
  name: string | null
  logoUrl: string | null
  website: string | null
}

function isBundleEntry(value: unknown): value is BundleEntry {
  return typeof value === 'object' && value !== null && 'resource' in value && typeof value.resource === 'object' && value.resource !== null
}

const NO_BRAND: BrandInfo = { name: null, logoUrl: null, website: null }

const trimSlashes = (url: string): string => url.replace(/\/+$/, '')

/** Fewer endpoints is narrower; on a tie a sub-brand (partOf) is narrower than its parent. */
const breadth = (org: BundleResource): number => (Array.isArray(org.endpoint) ? org.endpoint.length : 0) * 2 + (org.partOf === undefined ? 1 : 0)

/** The narrowest brand listing the endpoint; when sub-brands share it, their parent. */
function brandOfEndpoint(orgs: BundleResource[], endpoints: BundleResource[], address: string): BundleResource | undefined {
  const ids = new Set(endpoints.flatMap(e => (e.id && e.address && trimSlashes(e.address) === trimSlashes(address) ? [`Endpoint/${e.id}`] : [])))
  const listing = orgs.filter(org => org.endpoint?.some(ref => ref?.reference !== undefined && ids.has(ref.reference)))
  if (listing.length === 0) return undefined
  const narrowest = Math.min(...listing.map(breadth))
  const owners = listing.filter(org => breadth(org) === narrowest)
  return owners.length === 1 ? owners[0] : listing.find(org => org.partOf === undefined) ?? owners[0]
}

const identifiedBy = (org: BundleResource, wanted: { system?: string; value: string }): boolean =>
  org.identifier?.some(id => id?.value === wanted.value && (wanted.system === undefined || id.system === wanted.system)) ?? false

function selectBrand(resources: BundleResource[], { endpointAddress, identifier }: BrandSelection): BundleResource | undefined {
  const orgs = resources.filter(r => r.resourceType === 'Organization')
  const endpoints = resources.filter(r => r.resourceType === 'Endpoint')
  return (endpointAddress ? brandOfEndpoint(orgs, endpoints, endpointAddress) : undefined)
    ?? (identifier ? orgs.find(org => identifiedBy(org, identifier)) : undefined)
    ?? orgs[0]
}

/** Extract brand name and logo from a User-Access Brand Bundle, for the brand `selection` names (else the first). */
export function parseBrandBundle(bundle: unknown, selection: BrandSelection = {}): BrandInfo {
  if (typeof bundle !== 'object' || bundle === null) return NO_BRAND
  const entries: unknown = 'entry' in bundle ? bundle.entry : undefined
  if (!Array.isArray(entries)) return NO_BRAND

  const list: readonly unknown[] = entries
  const resources = list.filter(isBundleEntry).flatMap(e => (e.resource ? [e.resource] : []))
  const org = selectBrand(resources, selection)
  if (!org) return NO_BRAND

  const name = org.name != null && org.name !== "" ? org.name : null

  let logoUrl: string | null = null
  let website: string | null = null

  if (Array.isArray(org.extension)) {
    const brandExt = org.extension.find(
      (e) => e?.url === 'http://hl7.org/fhir/StructureDefinition/organization-brand'
    )
    if (brandExt) {
      const inner = brandExt.extension
      logoUrl = inner?.find(e => e.url === 'brandLogo')?.valueUrl ?? null
    }
  }

  const telecoms = org.telecom
  if (Array.isArray(telecoms)) {
    website = telecoms.find(t => t?.system === 'url')?.value ?? null
  }

  return { name, logoUrl, website }
}

let cachedBrand: BrandInfo | null = null
let fetchPromise: Promise<BrandInfo> | null = null
let fhirBaseUrl: string | null = null

/** Reads a FHIR server's SMART configuration, so branding shares the app's own discovery instead of asking again. */
export type SmartConfigurationReader = (fhirBaseUrl: string) => Promise<unknown>

let readConfiguration: SmartConfigurationReader | null = null

/** Point branding at the FHIR server the app launches against, whose SMART configuration names the brand bundle. */
export function setBrandingSource(url: string | null, reader: SmartConfigurationReader | null = null): void {
  fhirBaseUrl = url ? url.replace(/\/+$/, '') : null
  readConfiguration = reader
  cachedBrand = null
}

async function smartConfiguration(base: string, fetchFn: typeof fetch): Promise<unknown> {
  if (readConfiguration) return readConfiguration(base)
  const res = await fetchFn(`${base}/.well-known/smart-configuration`, { headers: { Accept: 'application/json' } })
  return res.ok ? res.json() : null
}

function brandBundleUrlFrom(config: unknown): string | null {
  if (typeof config !== 'object' || config === null || !('user_access_brand_bundle' in config)) return null
  const url = config.user_access_brand_bundle
  return typeof url === 'string' && url !== '' ? url : null
}

function brandIdentifierFrom(config: unknown): BrandSelection['identifier'] {
  if (typeof config !== 'object' || config === null || !('user_access_brand_identifier' in config)) return null
  const id: unknown = config.user_access_brand_identifier
  if (typeof id !== 'object' || id === null || !('value' in id) || typeof id.value !== 'string') return null
  const system = 'system' in id && typeof id.system === 'string' ? id.system : undefined
  return system ? { system, value: id.value } : { value: id.value }
}

/** Where the bundle is and which of its brands the server says it is, from one read of its SMART configuration. */
async function brandSource(fetchFn: typeof fetch): Promise<{ url: string; identifier: BrandSelection['identifier'] }> {
  if (!fhirBaseUrl) return { url: '/branding.json', identifier: null }
  try {
    const config = await smartConfiguration(fhirBaseUrl, fetchFn)
    return { url: brandBundleUrlFrom(config) ?? new URL('/branding.json', fhirBaseUrl).href, identifier: brandIdentifierFrom(config) }
  } catch {
    return { url: new URL('/branding.json', fhirBaseUrl).href, identifier: null }
  }
}

export async function resolveBrandBundleUrl(fetchFn: typeof fetch = fetch): Promise<string> {
  return (await brandSource(fetchFn)).url
}

function fetchBrand(): Promise<BrandInfo> {
  if (cachedBrand) return Promise.resolve(cachedBrand)
  if (fetchPromise) return fetchPromise

  const endpointAddress = fhirBaseUrl
  fetchPromise = brandSource(fetch)
    .then(async ({ url, identifier }) => {
      const res = await fetch(url, { headers: { Accept: 'application/fhir+json, application/json' } })
      if (!res.ok) throw new Error(String(res.status))
      cachedBrand = parseBrandBundle(await res.json(), { endpointAddress, identifier })
      return cachedBrand
    })
    .catch(() => {
      cachedBrand = NO_BRAND
      return cachedBrand
    })
    .finally(() => { fetchPromise = null })

  return fetchPromise
}

/** The User-Access Brand of the FHIR server the app launched against (cached, singleton). */
export function useBranding(): BrandInfo | null {
  const [brand, setBrand] = useState<BrandInfo | null>(cachedBrand)

  useEffect(() => {
    void fetchBrand().then(setBrand)
  }, [])

  return brand
}
