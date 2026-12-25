import { displayLocale, formatDate, type DateFormatOptions } from "./datetime"

export interface FhirExtensionLike {
  url: string
}

/** The first extension with this `url`, keeping the caller's extension type. */
export function extensionOf<E extends FhirExtensionLike>(extensions: readonly E[] | undefined, url: string): E | undefined {
  return extensions?.find((extension) => extension.url === url)
}

/** Every extension with this `url`, in order; empty when there is none. */
export function extensionsOf<E extends FhirExtensionLike>(extensions: readonly E[] | undefined, url: string): E[] {
  return extensions?.filter((extension) => extension.url === url) ?? []
}

export interface FhirBundleEntries<T> {
  entry?: readonly { resource?: T; search?: { mode?: string } }[]
}

/** Every resource present in a bundle, keeping its type; entries without a resource are dropped. */
export function bundleResources<T>(bundle: FhirBundleEntries<T>): T[] {
  return (bundle.entry ?? []).flatMap(({ resource }) => (resource == null ? [] : [resource]))
}

/** The matches on a searchset page: `_include`d resources and OperationOutcome entries are dropped. */
export function matchedResources<T>(page: FhirBundleEntries<T>): T[] {
  return (page.entry ?? []).flatMap(({ resource, search }) =>
    resource != null && (search?.mode ?? "match") === "match" ? [resource] : [],
  )
}

export interface FhirHumanName {
  use?: string
  text?: string
  family?: string
  given?: string[]
  prefix?: string[]
  suffix?: string[]
  period?: { start?: string; end?: string }
}

function part(values: readonly string[] | undefined): string {
  return values?.map((value) => value.trim()).filter((value) => value !== "").join(" ") ?? ""
}

/** One HumanName as display text: its `text` (FHIR's display form), else prefix + given + family + suffix. */
export function humanNameText(name: FhirHumanName | undefined): string | undefined {
  if (!name) return undefined
  const text = name.text?.trim()
  if (text) return text
  const composed = [part(name.prefix), part(name.given), name.family?.trim() ?? "", part(name.suffix)]
    .filter((segment) => segment !== "")
    .join(" ")
  return composed === "" ? undefined : composed
}

/** The display name of a list: the `official` entry, else the first. Undefined when it has nothing to show. */
export function formatHumanNames(names: readonly FhirHumanName[] | undefined): string | undefined {
  if (!names?.length) return undefined
  return humanNameText(names.find((name) => name.use === "official") ?? names[0])
}

/** UI label for a list of names: {@link formatHumanNames}, or "Unknown". */
export function formatHumanName(names?: readonly FhirHumanName[]): string {
  return formatHumanNames(names) ?? "Unknown"
}

function displayText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed === "" ? undefined : trimmed
}

function firstAmongCodings(concept: unknown, read: (coding: object) => unknown): string | undefined {
  if (typeof concept !== "object" || concept === null || !("coding" in concept) || !Array.isArray(concept.coding)) return undefined
  const codings: readonly unknown[] = concept.coding
  for (const coding of codings) {
    const value = typeof coding === "object" && coding !== null ? displayText(read(coding)) : undefined
    if (value) return value
  }
  return undefined
}

/** A CodeableConcept's name: the `text` a person gave it, else the first display among its codings. */
export function conceptName(concept: unknown): string | undefined {
  const text = typeof concept === "object" && concept !== null && "text" in concept ? displayText(concept.text) : undefined
  return text ?? firstAmongCodings(concept, (coding) => ("display" in coding ? coding.display : undefined))
}

/** {@link conceptName}, else the first bare code among its codings. */
export function conceptLabel(concept: unknown): string | undefined {
  return conceptName(concept) ?? firstAmongCodings(concept, (coding) => ("code" in coding ? coding.code : undefined))
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined
}

const READABLE_UNITS: Readonly<Record<string, string>> = {
  "mm[Hg]": "mmHg",
  Cel: "°C",
  "[degF]": "°F",
  "[lb_av]": "lb",
  "[oz_av]": "oz",
  "[in_i]": "in",
  "kg/m2": "kg/m²",
  "1": "",
}

function quantityParts(quantity: unknown): { value: string; unit: string } | undefined {
  const value = field(quantity, "value")
  if (typeof value !== "number") return undefined
  const unit = displayText(field(quantity, "unit")) ?? displayText(field(quantity, "code")) ?? ""
  return { value: `${displayText(field(quantity, "comparator")) ?? ""}${String(value)}`, unit: READABLE_UNITS[unit] ?? unit }
}

function quantityText(quantity: unknown): string | undefined {
  const parts = quantityParts(quantity)
  return parts && `${parts.value} ${parts.unit}`.trim()
}

function joined(parts: readonly (string | undefined)[], separator: string): string | undefined {
  return parts.every((text) => text !== undefined) ? parts.join(separator) : undefined
}

function rangeText(range: unknown): string | undefined {
  const low = quantityText(field(range, "low"))
  const high = quantityText(field(range, "high"))
  if (low && high) return `${low} – ${high}`
  return low ? `≥ ${low}` : high && `≤ ${high}`
}

function ratioText(ratio: unknown): string | undefined {
  return joined([quantityText(field(ratio, "numerator")), quantityText(field(ratio, "denominator"))], ":")
}

export interface FhirQuantity {
  value?: number
  comparator?: string
  unit?: string
  code?: string
}

export interface FhirRange {
  low?: FhirQuantity
  high?: FhirQuantity
}

export interface FhirRatio {
  numerator?: FhirQuantity
  denominator?: FhirQuantity
}

export interface FhirMoney {
  value?: number
  currency?: string
}

export interface FhirPeriod {
  start?: string
  end?: string
}

export function formatQuantity(quantity: FhirQuantity | undefined): string | undefined {
  return quantityText(quantity)
}

export function formatRange(range: FhirRange | undefined): string | undefined {
  return rangeText(range)
}

export function formatRatio(ratio: FhirRatio | undefined): string | undefined {
  return ratioText(ratio)
}

export function formatMoney(money: FhirMoney | undefined, locale: string = displayLocale()): string | undefined {
  if (typeof money?.value !== "number") return undefined
  const currency = money.currency ?? "USD"
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(money.value)
  } catch {
    return `${money.value.toFixed(2)} ${currency}`
  }
}

export function formatPeriod(period: FhirPeriod | undefined, options?: DateFormatOptions): string | undefined {
  const start = formatDate(period?.start, options)
  const end = formatDate(period?.end, options)
  if (!start && !end) return undefined
  return start === end ? start : `${start} – ${end}`.trim()
}

/** The value[x] of an Observation or one of its components. */
function measuredValue(holder: unknown): string | undefined {
  const range = field(holder, "valueRange")
  const ratio = field(holder, "valueRatio")
  const plain = field(holder, "valueBoolean") ?? field(holder, "valueInteger")
  return quantityText(field(holder, "valueQuantity"))
    ?? displayText(field(holder, "valueString"))
    ?? conceptName(field(holder, "valueCodeableConcept"))
    ?? (typeof plain === "boolean" || typeof plain === "number" ? String(plain) : undefined)
    ?? rangeText(range)
    ?? ratioText(ratio)
}

const SYSTOLIC = "8480-6"
const DIASTOLIC = "8462-4"

function hasCode(concept: unknown, code: string): boolean {
  const codings = field(concept, "coding")
  return Array.isArray(codings) && codings.some((coding: unknown) => field(coding, "code") === code)
}

function bloodPressure(components: readonly unknown[]): string | undefined {
  const [systolic, diastolic] = [SYSTOLIC, DIASTOLIC].map((code) =>
    quantityParts(field(components.find((component) => hasCode(field(component, "code"), code)), "valueQuantity")))
  return systolic && diastolic ? `${systolic.value}/${diastolic.value} ${systolic.unit}`.trim() : undefined
}

/** What an Observation found, as text: its value, a blood pressure as "120/80 mmHg", else each labelled component. */
export function observationValue(observation: unknown): string | undefined {
  const list = field(observation, "component")
  const components: readonly unknown[] = Array.isArray(list) ? list : []
  const labelled = components.flatMap((component) => {
    const value = measuredValue(component)
    return value === undefined ? [] : [[conceptName(field(component, "code")), value].filter(Boolean).join(" ")]
  })
  return measuredValue(observation) ?? bloodPressure(components) ?? (labelled.length ? labelled.join(" · ") : undefined)
}

export interface FhirIdentifier {
  use?: string
  type?: { coding?: { system?: string; code?: string }[]; text?: string }
  system?: string
  value?: string
}

const IDENTIFIER_TYPE_SYSTEM = "http://terminology.hl7.org/CodeSystem/v2-0203"

const isCurrent = (identifier: FhirIdentifier): boolean => identifier.use !== "old"

const typedAs = (code: string) => (identifier: FhirIdentifier): boolean =>
  isCurrent(identifier)
    && (identifier.type?.coding?.some((coding) => coding.system === IDENTIFIER_TYPE_SYSTEM && coding.code === code) ?? false)

/** The current identifier typed MR (v2-0203). Undefined when there is none, so no other identifier is shown as an MRN. */
export function medicalRecordNumber(identifiers: readonly FhirIdentifier[] | undefined): string | undefined {
  return displayText(identifiers?.find(typedAs("MR"))?.value)
}

export interface FhirCoverageIds {
  identifier?: readonly FhirIdentifier[]
  subscriberId?: string
}

/** A Coverage's member id: the current identifier typed MB (v2-0203), else subscriberId, else the first current identifier. */
export function memberId(coverage: FhirCoverageIds): string | undefined {
  const identifiers = coverage.identifier ?? []
  return displayText(identifiers.find(typedAs("MB"))?.value)
    ?? displayText(coverage.subscriberId)
    ?? displayText(identifiers.find(isCurrent)?.value)
}

const COVERAGE_CLASS_SYSTEM = "http://terminology.hl7.org/CodeSystem/coverage-class"

export interface FhirCoverageClass {
  type?: { coding?: readonly { system?: string; code?: string }[] }
  value?: string
  name?: string
}

export interface FhirCoverageParts {
  class?: readonly FhirCoverageClass[]
  payor?: readonly { reference?: string; display?: string; identifier?: { value?: string } }[]
  contained?: readonly { id?: string; name?: unknown }[]
}

/** The Coverage class of this code (`group`, `plan`, `rxbin`, ...), preferring the coverage-class system or none over another. */
export function coverageClass(coverage: FhirCoverageParts, code: string): FhirCoverageClass | undefined {
  const codedIn = (accepts: (system: string | undefined) => boolean) =>
    coverage.class?.find((entry) => entry.type?.coding?.some((coding) => coding.code === code && accepts(coding.system)))
  return codedIn((system) => system === undefined || system === COVERAGE_CLASS_SYSTEM) ?? codedIn(() => true)
}

/** That class's name, else its value. */
export function coverageClassName(coverage: FhirCoverageParts, code: string): string | undefined {
  const entry = coverageClass(coverage, code)
  return displayText(entry?.name) ?? displayText(entry?.value)
}

/** The first payor's display, else the contained resource it points at by name, else its identifier. */
export function payerName(coverage: FhirCoverageParts): string | undefined {
  for (const payor of coverage.payor ?? []) {
    const contained = payor.reference?.startsWith("#")
      ? coverage.contained?.find((resource) => `#${resource.id ?? ""}` === payor.reference)
      : undefined
    const name = displayText(payor.display) ?? displayText(contained?.name) ?? displayText(payor.identifier?.value)
    if (name) return name
  }
  return undefined
}
