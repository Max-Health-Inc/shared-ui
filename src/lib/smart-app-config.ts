// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../vite-env.d.ts" />

import { setBrandingSource, type SmartConfigurationReader } from "../hooks/use-branding"
import { probeSession, type SessionProbe } from "./silent-sign-in"

/**
 * SMART app config from the app's own `import.meta.env`. The env must be passed in: Vite inlines
 * `import.meta.env` when this package is built, so reading it here would freeze every value to its fallback.
 */

const browserOrigin = (): string => (typeof window !== "undefined" ? window.location.origin : "")

/** The Vite env values this module reads; `import.meta.env` satisfies it structurally. */
export interface SmartAppEnv {
  readonly BASE_URL?: string
  readonly VITE_PROXY_BASE?: string
  readonly VITE_PROXY_PREFIX?: string
  readonly VITE_FHIR_SERVER_ID?: string
  readonly VITE_FHIR_VERSION?: string
  readonly VITE_CLIENT_ID?: string
  readonly VITE_REDIRECT_URI?: string
  readonly VITE_SCOPES?: string
  /** Where a signed-in user manages their account; the header's identity links here. */
  readonly VITE_ACCOUNT_URL?: string
  /** The deployment's release channel, set by the deploy job: `beta` marks a test deployment. */
  readonly VITE_RELEASE_CHANNEL?: string
  /** Answers `{ active }` for the identity provider's session; a silent sign-in asks it before leaving the page. */
  readonly VITE_SESSION_PROBE_URL?: string
}

/** Module-level so shared components without the app's env (AppHeader's home link) can read it. */
let basePath = "/"

/**
 * The app's own root URL (it may live under a sub-path), always ending in a slash. "/" until
 * {@link createSmartAppConfig} runs; just the base path outside a browser.
 */
export function appBaseUrl(): string {
  return `${browserOrigin()}${basePath}`
}

/** The app's base path, always ending in a slash: {@link appBaseUrl} without the origin. */
export function appBasePath(): string {
  return basePath
}

/** Record the app's base path. Exported for apps that build their config by hand. */
export function setAppBasePath(base: string | undefined): void {
  if (!base) basePath = "/"
  else basePath = base.endsWith("/") ? base : `${base}/`
}

let accountUrl: string | undefined

/** The account page the app was configured with, for the shell's header; undefined when none. */
export function configuredAccountUrl(): string | undefined {
  return accountUrl
}

/** Record the account page. Exported for apps that build their config by hand. */
export function setAccountUrl(url: string | undefined): void {
  const trimmed = url?.trim()
  accountUrl = trimmed === "" ? undefined : trimmed
}

let deploymentStage: string | undefined

/** The stage the app was configured with (`beta`, `RELEASE`, `production`), for the test-environment banner. */
export function configuredDeploymentStage(): string | undefined {
  return deploymentStage
}

/** Record the deployment stage. Exported for apps that learn it at runtime or build their config by hand. */
export function setDeploymentStage(stage: string | undefined): void {
  const trimmed = stage?.trim()
  deploymentStage = trimmed === "" ? undefined : trimmed
}

let sessionProbe: SessionProbe | undefined

/** The probe the app was configured with, which a silent sign-in asks first; undefined when none. */
export function configuredSessionProbe(): SessionProbe | undefined {
  return sessionProbe
}

/** Record the session probe URL. Exported for apps that build their config by hand. */
export function setSessionProbeUrl(url: string | undefined): void {
  const trimmed = url?.trim()
  sessionProbe = trimmed ? probeSession(trimmed) : undefined
}

/** A test deployment, where real patient data must not be entered: `beta`, whichever vocabulary named it. */
export function isTestStage(stage: string | undefined): boolean {
  return stage?.trim().toLowerCase() === "beta"
}

export interface SmartAppConfig {
  proxyBase: string
  proxyPrefix: string
  fhirServerId: string
  fhirVersion: string
  clientId: string
  redirectUri: string
  scopes: string
  accountUrl?: string
  deploymentStage?: string
}

interface SmartAppDefaults {
  clientId: string
  scopes: string
  /** The app's own `import.meta.env`, passed verbatim. */
  env: SmartAppEnv
}

export function createSmartAppConfig(defaults: SmartAppDefaults): SmartAppConfig {
  const { env } = defaults
  setAppBasePath(env.BASE_URL)
  setAccountUrl(env.VITE_ACCOUNT_URL)
  setDeploymentStage(env.VITE_RELEASE_CHANNEL)
  setSessionProbeUrl(env.VITE_SESSION_PROBE_URL)
  return {
    accountUrl: configuredAccountUrl(),
    deploymentStage: configuredDeploymentStage(),
    proxyBase: env.VITE_PROXY_BASE ?? browserOrigin(),
    proxyPrefix: env.VITE_PROXY_PREFIX ?? "proxy-smart-backend",
    fhirServerId: env.VITE_FHIR_SERVER_ID ?? "hapi-fhir-server",
    fhirVersion: env.VITE_FHIR_VERSION ?? "R4",
    clientId: env.VITE_CLIENT_ID ?? defaults.clientId,
    redirectUri: env.VITE_REDIRECT_URI ?? `${appBaseUrl()}callback`,
    scopes: env.VITE_SCOPES ?? defaults.scopes,
  }
}

// ─── SmartAuth bootstrap helper ──────────────────────────────────────────────

type SmartAuthConstructor<T> = new (opts: {
  clientId: string
  redirectUri: string
  postLogoutRedirectUri: string
  fhirBaseUrl: string
  scopes: string
  storagePrefix: string
  resources?: readonly string[]
}) => T

interface CreateSmartAuthOptions<T> {
  config: SmartAppConfig
  SmartAuth: SmartAuthConstructor<T>
  storagePrefix: string
  /** The SMART client's own cached discovery, e.g. smart-auth's `smartConfigurationFor`, so branding asks no second time. */
  smartConfiguration?: SmartConfigurationReader
  /** Further RFC 8707 resources to name at sign-in, each served later from the refresh token. */
  resources?: readonly string[]
}

/** FHIR base URL from app config, for callers that need it without a SmartAuth instance. */
export function buildFhirBaseUrl(cfg: SmartAppConfig): string {
  const base = cfg.proxyBase.replace(/\/+$/, "")
  const segments = [cfg.proxyPrefix, cfg.fhirServerId, cfg.fhirVersion].filter(Boolean)
  return `${base}/${segments.join("/")}`
}

/** The SMART App Store of the proxy this app signs in against, for the header's `appStoreUrl`. */
export function buildAppStoreUrl(cfg: Pick<SmartAppConfig, "proxyBase">): string {
  return `${cfg.proxyBase.replace(/\/+$/, "")}/apps`
}

/** `const { smartAuth, fhirBaseUrl } = createSmartAuth({ config, SmartAuth, storagePrefix: "my_app_" })` */
export function createSmartAuth<T>({ config, SmartAuth, storagePrefix, smartConfiguration, resources }: CreateSmartAuthOptions<T>): {
  smartAuth: T
  fhirBaseUrl: string
} {
  const fhirBaseUrl = buildFhirBaseUrl(config)
  setBrandingSource(fhirBaseUrl, smartConfiguration ?? null)
  const smartAuth = new SmartAuth({
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    postLogoutRedirectUri: appBaseUrl(),
    fhirBaseUrl,
    scopes: config.scopes,
    storagePrefix,
    ...(resources?.length ? { resources } : {}),
  })
  return { smartAuth, fhirBaseUrl }
}
