export interface FhirReference {
  resourceType: string
  id: string
}

const LITERAL_REFERENCE = /^(?:https?:\/\/\S+\/)?([A-Z][A-Za-z]+)\/([A-Za-z0-9.-]{1,64})(?:\/_history\/[A-Za-z0-9.-]{1,64})?$/

/** Type and id of a literal reference such as `Patient/123` or a SMART `fhirUser` URL; null for anything else. */
export function parseFhirReference(reference: string | undefined): FhirReference | null {
  const match = LITERAL_REFERENCE.exec(reference?.trim().replace(/\/+$/, "") ?? "")
  const resourceType = match?.[1]
  const id = match?.[2]
  return resourceType && id ? { resourceType, id } : null
}

/** A literal reference rewritten as `Type/id`, dropping the server base and version; null for anything else. */
export function relativeReference(reference: string | undefined): string | null {
  const parsed = parseFhirReference(reference)
  return parsed ? `${parsed.resourceType}/${parsed.id}` : null
}

/** The id of a reference to the given type, or null when it names something else. */
export function referenceId(reference: string | undefined, resourceType: string): string | null {
  const parsed = parseFhirReference(reference)
  return parsed?.resourceType === resourceType ? parsed.id : null
}

export type FhirUserRole = "patient" | "practitioner" | "related-person" | "person" | "unknown"

export interface ClassifiedFhirUser {
  role: FhirUserRole
  resourceType?: string
  id?: string
  /** Relative `Type/id`, without server base or version. */
  reference?: string
}

const ROLE_BY_TYPE: ReadonlyMap<string, FhirUserRole> = new Map([
  ["Patient", "patient"],
  ["Practitioner", "practitioner"],
  ["PractitionerRole", "practitioner"],
  ["RelatedPerson", "related-person"],
  ["Person", "person"],
])

/** The role a SMART `fhirUser` claim (or any literal reference) names, with its type, id and relative reference. */
export function parseFhirUser(fhirUser: string | undefined): ClassifiedFhirUser {
  const parsed = parseFhirReference(fhirUser)
  if (!parsed) return { role: "unknown" }
  const { resourceType, id } = parsed
  return { role: ROLE_BY_TYPE.get(resourceType) ?? "unknown", resourceType, id, reference: `${resourceType}/${id}` }
}

/** Whether a reference such as a SMART `fhirUser` names a clinician: a Practitioner or a PractitionerRole. */
export function isPractitionerReference(fhirUser: string | undefined): boolean {
  return parseFhirUser(fhirUser).role === "practitioner"
}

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

/** The value[x] of an Observation or one of its components. */
function measuredValue(holder: unknown): string | undefined {
  const range = field(holder, "valueRange")
  const ratio = field(holder, "valueRatio")
  const plain = field(holder, "valueBoolean") ?? field(holder, "valueInteger")
  return quantityText(field(holder, "valueQuantity"))
    ?? displayText(field(holder, "valueString"))
    ?? conceptName(field(holder, "valueCodeableConcept"))
    ?? (typeof plain === "boolean" || typeof plain === "number" ? String(plain) : undefined)
    ?? joined([quantityText(field(range, "low")), quantityText(field(range, "high"))], " – ")
    ?? joined([quantityText(field(ratio, "numerator")), quantityText(field(ratio, "denominator"))], ":")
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
