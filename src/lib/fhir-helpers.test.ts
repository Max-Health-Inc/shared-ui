import { afterEach, describe, expect, it } from "bun:test"
import {
  bundleResources,
  conceptLabel,
  conceptName,
  coverageClass,
  coverageClassName,
  extensionOf,
  extensionsOf,
  formatHumanName,
  formatHumanNames,
  formatMoney,
  formatPeriod,
  formatQuantity,
  formatRange,
  formatRatio,
  humanNameText,
  matchedResources,
  medicalRecordNumber,
  memberId,
  observationValue,
  payerName,
} from "./fhir-helpers"
import { setUiLanguage } from "./ui-language"

describe("humanNameText", () => {
  it("is undefined for no name or a name with nothing usable", () => {
    expect(humanNameText(undefined)).toBeUndefined()
    expect(humanNameText({})).toBeUndefined()
    expect(humanNameText({ given: [" "], family: "  ", text: "   " })).toBeUndefined()
  })

  it("prefers text, the form FHIR defines for display", () => {
    expect(humanNameText({ text: "Johnny S", family: "Smith", given: ["John"] })).toBe("Johnny S")
  })

  it("composes prefix, given, family and suffix in order", () => {
    expect(humanNameText({ prefix: ["Prof.", "Dr."], given: ["Anna", "Maria"], family: "Müller", suffix: ["PhD"] })).toBe(
      "Prof. Dr. Anna Maria Müller PhD",
    )
  })

  it("skips blank parts instead of leaving double spaces", () => {
    expect(humanNameText({ given: ["", "Baby"], family: " Smith " })).toBe("Baby Smith")
  })
})

describe("formatHumanNames", () => {
  it("is undefined for no names", () => {
    expect(formatHumanNames(undefined)).toBeUndefined()
    expect(formatHumanNames([])).toBeUndefined()
  })

  it("prefers the official name over the first", () => {
    expect(
      formatHumanNames([
        { use: "nickname", given: ["Johnny"] },
        { use: "official", given: ["John"], family: "Smith" },
      ]),
    ).toBe("John Smith")
  })

  it("falls back to the first name without an official one", () => {
    expect(formatHumanNames([{ family: "Primary", given: ["First"] }, { family: "Maiden" }])).toBe("First Primary")
  })
})

describe("formatHumanName", () => {
  it("returns 'Unknown' when nothing formats", () => {
    expect(formatHumanName(undefined)).toBe("Unknown")
    expect(formatHumanName([])).toBe("Unknown")
    expect(formatHumanName([{ use: "official" }])).toBe("Unknown")
    expect(formatHumanName([{ text: "" }])).toBe("Unknown")
  })

  it("formats the display name of the list", () => {
    expect(formatHumanName([{ family: "Müller-Lüdenscheidt", given: ["Öztürk"], suffix: ["Jr."] }])).toBe(
      "Öztürk Müller-Lüdenscheidt Jr.",
    )
  })
})

describe("conceptName", () => {
  const coded = { coding: [{ system: "http://snomed.info/sct", code: "38341003", display: "Hypertensive disorder" }] }

  it("prefers the text a person gave the concept over the coded display", () => {
    expect(conceptName({ ...coded, text: "High blood pressure" })).toBe("High blood pressure")
  })

  it("falls back to the first coding's display", () => {
    expect(conceptName(coded)).toBe("Hypertensive disorder")
    expect(conceptName({ ...coded, text: "  " })).toBe("Hypertensive disorder")
  })

  it("takes the first coding that has a display, as Blue Button v3 puts it on the second", () => {
    expect(conceptName({ coding: [{ system: "https://bluebutton.cms.gov/resources/codesystem/eob-type", code: "CARRIER" }, { code: "professional", display: "Professional" }] })).toBe("Professional")
  })

  it("is undefined for a concept with no name, or for no concept", () => {
    expect(conceptName({ coding: [{ code: "38341003" }] })).toBeUndefined()
    expect(conceptName({ coding: "not a list", text: 7 })).toBeUndefined()
    expect(conceptName(undefined)).toBeUndefined()
    expect(conceptName("Hypertension")).toBeUndefined()
  })
})

describe("conceptLabel", () => {
  it("names the concept like conceptName", () => {
    expect(conceptLabel({ text: "Hives", coding: [{ code: "126485001", display: "Urticaria" }] })).toBe("Hives")
  })

  it("falls back to the bare code when the concept has no name", () => {
    expect(conceptLabel({ coding: [{ system: "http://loinc.org", code: "8867-4" }] })).toBe("8867-4")
  })

  it("is undefined when there is nothing to show", () => {
    expect(conceptLabel({ coding: [] })).toBeUndefined()
    expect(conceptLabel(null)).toBeUndefined()
  })
})

describe("medicalRecordNumber", () => {
  const typed = (code: string, value: string, use?: string) => ({
    use,
    type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0203", code }] },
    value,
  })

  it("reads the identifier typed MR, wherever it sits in the list", () => {
    const identifiers = [
      { system: "https://github.com/synthetichealth/synthea", value: "8c5f1e7a-uuid" },
      typed("SS", "999-12-3456"),
      typed("MR", "MRN-4711"),
    ]
    expect(medicalRecordNumber(identifiers)).toBe("MRN-4711")
  })

  it("never shows another identifier as the MRN", () => {
    expect(medicalRecordNumber([typed("SS", "999-12-3456"), { system: "urn:party-id", value: "42" }])).toBeUndefined()
    expect(medicalRecordNumber(undefined)).toBeUndefined()
  })

  it("skips a retired MRN for the current one", () => {
    expect(medicalRecordNumber([typed("MR", "OLD-1", "old"), typed("MR", "NEW-2")])).toBe("NEW-2")
  })

  it("ignores an MR code from another code system", () => {
    expect(medicalRecordNumber([{ type: { coding: [{ system: "urn:local", code: "MR" }] }, value: "x" }])).toBeUndefined()
  })
})

describe("memberId", () => {
  const v20203 = "http://terminology.hl7.org/CodeSystem/v2-0203"

  it("reads the MB-typed identifier of a CARIN Blue Button Coverage, not the first one", () => {
    const coverage = {
      resourceType: "Coverage",
      status: "active",
      identifier: [
        { system: "https://bluebutton.cms.gov/resources/identifier/coverage-id", value: "part-a-99999999999" },
        {
          type: { coding: [{ system: v20203, code: "MB", display: "Member Number" }] },
          system: "https://bluebutton.cms.gov/resources/variables/bene_id",
          value: "1S00E00AA00",
        },
      ],
      subscriberId: "SUB-1",
    }
    expect(memberId(coverage)).toBe("1S00E00AA00")
  })

  it("falls back to subscriberId when no identifier is typed MB", () => {
    const coverage = {
      resourceType: "Coverage",
      identifier: [{ system: "urn:oid:2.16.840.1.113883.3.1234", value: "POLICY-42" }],
      subscriberId: "W123456789",
    }
    expect(memberId(coverage)).toBe("W123456789")
  })

  it("falls back to the first current identifier when there is neither", () => {
    const coverage = {
      identifier: [
        { use: "old", value: "RETIRED-1" },
        { system: "urn:payer:member", value: "M-77" },
      ],
    }
    expect(memberId(coverage)).toBe("M-77")
  })

  it("skips a retired MB identifier and ignores blank values", () => {
    const coverage = {
      identifier: [
        { use: "old", type: { coding: [{ system: v20203, code: "MB" }] }, value: "OLD-MB" },
        { type: { coding: [{ system: v20203, code: "MB" }] }, value: "  " },
      ],
      subscriberId: "SUB-9",
    }
    expect(memberId(coverage)).toBe("SUB-9")
  })

  it("is undefined for a Coverage that carries no id at all", () => {
    expect(memberId({})).toBeUndefined()
    expect(memberId({ identifier: [], subscriberId: "" })).toBeUndefined()
  })
})

describe("extensionOf / extensionsOf", () => {
  const race = "http://hl7.org/fhir/us/core/StructureDefinition/us-core-race"
  const extensions = [
    { url: race, valueString: "first" },
    { url: "other", valueString: "skip" },
    { url: race, valueString: "second" },
  ]

  it("finds the first extension with the url and keeps its type", () => {
    expect(extensionOf(extensions, race)?.valueString).toBe("first")
    expect(extensionOf(extensions, "missing")).toBeUndefined()
    expect(extensionOf(undefined, race)).toBeUndefined()
  })

  it("lists every extension with the url in order", () => {
    expect(extensionsOf(extensions, race).map((extension) => extension.valueString)).toEqual(["first", "second"])
    expect(extensionsOf(undefined, race)).toEqual([])
  })
})

describe("bundleResources / matchedResources", () => {
  const page = {
    entry: [
      { resource: { id: "p1" }, search: { mode: "match" } },
      { resource: { id: "org" }, search: { mode: "include" } },
      { search: { mode: "match" } },
      { resource: { id: "p2" } },
      { resource: { id: "oo" }, search: { mode: "outcome" } },
    ],
  }

  it("keeps every present resource", () => {
    expect(bundleResources(page).map((r) => r.id)).toEqual(["p1", "org", "p2", "oo"])
    expect(bundleResources({})).toEqual([])
  })

  it("keeps only the matches, treating an entry without a mode as one", () => {
    expect(matchedResources(page).map((r) => r.id)).toEqual(["p1", "p2"])
  })
})

describe("observationValue", () => {
  const loinc = (code: string, text?: string) => ({ coding: [{ system: "http://loinc.org", code }], ...(text ? { text } : {}) })
  const pressure = (value: number) => ({ value, unit: "mm[Hg]" })

  it("reads a quantity with its unit, comparator and a value of zero", () => {
    expect(observationValue({ valueQuantity: { value: 5.4, unit: "%" } })).toBe("5.4 %")
    expect(observationValue({ valueQuantity: { value: 0.1, comparator: "<", code: "mg/dL" } })).toBe("<0.1 mg/dL")
    expect(observationValue({ valueQuantity: { value: 0 } })).toBe("0")
  })

  it("writes UCUM units the way people read them", () => {
    expect(observationValue({ valueQuantity: { value: 98.6, unit: "[degF]" } })).toBe("98.6 °F")
    expect(observationValue({ valueQuantity: { value: 37, code: "Cel" } })).toBe("37 °C")
  })

  it("reads the other value types", () => {
    expect(observationValue({ valueString: "Not detected" })).toBe("Not detected")
    expect(observationValue({ valueCodeableConcept: { text: "Never smoker" } })).toBe("Never smoker")
    expect(observationValue({ valueBoolean: false })).toBe("false")
    expect(observationValue({ valueInteger: 3 })).toBe("3")
    expect(observationValue({ valueRange: { low: { value: 1 }, high: { value: 5, unit: "mg" } } })).toBe("1 – 5 mg")
    expect(observationValue({ valueRatio: { numerator: { value: 1 }, denominator: { value: 128 } } })).toBe("1:128")
  })

  it("puts systolic before diastolic whatever order they came in", () => {
    const component = [
      { code: loinc("8462-4"), valueQuantity: pressure(80) },
      { code: loinc("8480-6"), valueQuantity: pressure(120) },
    ]
    expect(observationValue({ component })).toBe("120/80 mmHg")
  })

  it("labels the parts of anything that is not a blood pressure", () => {
    const component = [
      { code: loinc("9269-2", "Total"), valueInteger: 15 },
      { code: loinc("9268-4", "Motor"), valueInteger: 6 },
      { code: loinc("9270-0", "Verbal") },
    ]
    expect(observationValue({ component })).toBe("Total 15 · Motor 6")
    expect(observationValue({ component: [{ code: loinc("8480-6", "Systolic"), valueQuantity: pressure(120) }] })).toBe("Systolic 120 mmHg")
  })

  it("is undefined when nothing was measured", () => {
    expect(observationValue(undefined)).toBeUndefined()
    expect(observationValue({ valueQuantity: { unit: "kg" }, valueString: " ", component: [] })).toBeUndefined()
  })
})

describe("coverage classes", () => {
  const classSystem = "http://terminology.hl7.org/CodeSystem/coverage-class"
  const coverage = {
    class: [
      { type: { coding: [{ system: classSystem, code: "plan" }] }, value: "P-1", name: "Gold PPO" },
      { type: { coding: [{ code: "group" }] }, value: "G-42" },
      { type: { coding: [{ system: "https://example.org/other", code: "rxbin" }] }, value: "610014" },
    ],
  }

  it("finds a class by its coverage-class code, with or without a system", () => {
    expect(coverageClass(coverage, "plan")?.value).toBe("P-1")
    expect(coverageClass(coverage, "group")?.value).toBe("G-42")
    expect(coverageClass(coverage, "rxpcn")).toBeUndefined()
  })

  it("falls back to a class coded in another system", () => {
    expect(coverageClass(coverage, "rxbin")?.value).toBe("610014")
  })

  it("prefers the standard coding over an earlier class in another system", () => {
    const payerPlan = { type: { coding: [{ system: "https://example.org/other", code: "plan" }] }, value: "X-9", name: "Payer plan" }
    expect(coverageClassName({ class: [payerPlan, ...coverage.class] }, "plan")).toBe("Gold PPO")
  })

  it("names a class by its name, else its value", () => {
    expect(coverageClassName(coverage, "plan")).toBe("Gold PPO")
    expect(coverageClassName(coverage, "group")).toBe("G-42")
    expect(coverageClassName({}, "group")).toBeUndefined()
  })
})

describe("payerName", () => {
  it("prefers the payor's display", () => {
    expect(payerName({ payor: [{ reference: "Organization/1", display: "Acme Health" }] })).toBe("Acme Health")
  })

  it("names a contained payor, else falls back to its identifier", () => {
    expect(payerName({ payor: [{ reference: "#payer" }], contained: [{ id: "payer", name: "CMS" }] })).toBe("CMS")
    expect(payerName({ payor: [{ identifier: { value: "PAYER-9" } }] })).toBe("PAYER-9")
    expect(payerName({ payor: [{ reference: "Organization/1" }] })).toBeUndefined()
  })

  it("accepts any contained resource and names only one with a text name", () => {
    const contained = [{ id: "p", name: [{ family: "Doe" }] }, { id: "org", name: "Acme" }]
    expect(payerName({ payor: [{ reference: "#p", identifier: { value: "X" } }], contained })).toBe("X")
    expect(payerName({ payor: [{ reference: "#org" }], contained })).toBe("Acme")
  })
})

describe("FHIR value formatters", () => {
  afterEach(() => setUiLanguage(undefined))

  it("writes a Quantity with its comparator and a readable unit", () => {
    expect(formatQuantity({ value: 120, unit: "mm[Hg]" })).toBe("120 mmHg")
    expect(formatQuantity({ value: 5, comparator: "<", code: "mg" })).toBe("<5 mg")
    expect(formatQuantity({ value: 0.47, code: "1" })).toBe("0.47")
    expect(formatQuantity({ value: 2, comparator: "<", unit: "1" })).toBe("<2")
    expect(formatQuantity({ unit: "mg" })).toBeUndefined()
    expect(formatQuantity(undefined)).toBeUndefined()
  })

  it("writes a Range, open at either end", () => {
    expect(formatRange({ low: { value: 3, unit: "mg" }, high: { value: 7, unit: "mg" } })).toBe("3 mg – 7 mg")
    expect(formatRange({ low: { value: 3, unit: "mg" } })).toBe("≥ 3 mg")
    expect(formatRange({ high: { value: 7, unit: "mg" } })).toBe("≤ 7 mg")
    expect(formatRange({})).toBeUndefined()
  })

  it("writes a Ratio only when both sides are known", () => {
    expect(formatRatio({ numerator: { value: 1 }, denominator: { value: 128 } })).toBe("1:128")
    expect(formatRatio({ numerator: { value: 500, unit: "mg" }, denominator: { value: 1, unit: "tablet" } })).toBe("500 mg:1 tablet")
    expect(formatRatio({ numerator: { value: 1 } })).toBeUndefined()
  })

  it("writes Money in the display language, keeping an unknown currency readable", () => {
    expect(formatMoney({ value: 1234.5, currency: "USD" })).toBe("$1,234.50")
    expect(formatMoney({ value: 12 })).toBe("$12.00")
    setUiLanguage("de")
    expect(formatMoney({ value: 1234.5, currency: "EUR" })?.replace(/\u00a0/g, " ")).toBe("1.234,50 €")
    expect(formatMoney({ value: 3, currency: "not-a-code" }, "en")).toBe("3.00 not-a-code")
    expect(formatMoney({ currency: "USD" })).toBeUndefined()
  })

  it("writes a Period as a date range, open at either end", () => {
    expect(formatPeriod({ start: "2024-01-01", end: "2024-06-30" })).toBe("Jan 1, 2024 – Jun 30, 2024")
    expect(formatPeriod({ start: "2024-01-01" })).toBe("Jan 1, 2024 –")
    expect(formatPeriod({ end: "2024-06" }, { month: "long" })).toBe("– June 2024")
    expect(formatPeriod({ start: "2024-01-01", end: "2024-01-01" })).toBe("Jan 1, 2024")
    expect(formatPeriod({})).toBeUndefined()
    expect(formatPeriod(undefined)).toBeUndefined()
  })
})
